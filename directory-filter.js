"use strict";

const { assertOperationLock } = require("./operation-lock");
const { unsupportedStructureMessage } = require("./compatibility-message");

const fs = require("node:fs/promises");
const path = require("node:path");
const os = require("node:os");
const { createHash, randomUUID } = require("node:crypto");
const acorn = require("acorn");
const { transformHeader, transformStartupHeader } = require("./directory-filter-header");
const { discoverCatalog, discoverHeader, discoverNavigation, reviewedCatalog } = require("./directory-filter-structure");
const { discoverHistoricalHeader, discoverStartupHeader, discoverStartupProjects, validateHistoricalStartupModule } = require("./startup-chat-structure");
const { transformHistoricalHistory } = require("./historical-history-header");
const { discoverMixedHistory, mixedProjects, validateMixedModule } = require("./mixed-history-structure");

// Serialized into Codex's existing module. No conversation text or filesystem
// access is needed: the adapter supplies the native workspace and row metadata.
function createDirectoryFilterRuntime(React, jsx, useAtom, useRows, useProjects, storage, events, language) {
  const listeners = new Set();
  const modes = new Map();
  const japanese = language?.startsWith("ja");
  const labels = japanese ? { current: "このディレクトリ", unknown: "所属不明", scope: "会話の表示範囲", noFolder: "フォルダーを開いてください" } :
    { current: "This directory", unknown: "Unknown folder", scope: "Conversation scope", noFolder: "Open a folder to filter conversations" };
  function normalize(value) {
    if (typeof value !== "string" || !value.trim()) return null;
    let result = value.replace(/\\/g, "/");
    const windows = /^[a-z]:\//i.test(result) || result.startsWith("//");
    if (!windows && !result.startsWith("/")) return null;
    result = result.replace(/\/+$/, "") || "/";
    return windows ? result.toLowerCase() : result;
  }
  function belongs(row, roots) {
    // In a Remote-SSH extension host, that host's filesystem is still "local"
    // to Codex. Explicit Codex remote/durable hosts must never match by path alone.
    if (row?.hostId !== "local") return false;
    const cwd = normalize(row.cwd);
    return cwd != null && roots.some(root => cwd === root || cwd.startsWith(root === "/" ? root : root + "/"));
  }
  function notify() { for (const listener of listeners) listener(); }
  events?.addEventListener("storage", event => {
    if (event.key == null || event.key.startsWith("codex-ui-customizer.directory-scope.v1:")) {
      modes.clear(); notify();
    }
  });
  const subscribe = listener => { listeners.add(listener); return () => listeners.delete(listener); };
  function keyFor(roots) { return "codex-ui-customizer.directory-scope.v1:" + JSON.stringify([...new Set(roots)].sort()); }
  function read(key) {
    if (!modes.has(key)) {
      let mode;
      try { mode = storage?.getItem(key); } catch { /* Memory still works when storage is unavailable. */ }
      modes.set(key, mode === "all" ? "all" : "directory");
    }
    return modes.get(key);
  }
  function setMode(key, mode) {
    modes.set(key, mode === "all" ? "all" : "directory");
    try { storage?.setItem(key, modes.get(key)); } catch { /* Keep the current window usable. */ }
    notify();
  }
  function useScope() {
    const projects = useProjects();
    const roots = [...new Set(Object.values(projects ?? {}).flatMap(project => project.rootPaths ?? []).map(normalize).filter(Boolean))].sort();
    const key = keyFor(roots);
    const mode = React.useSyncExternalStore(subscribe, () => read(key), () => "directory");
    return { roots, key, mode: roots.length ? mode : "all" };
  }
  function Controls() {
    const scope = useScope();
    return jsx("select", {
      "aria-label": labels.scope,
      title: scope.roots.length ? scope.roots.join("\n") : labels.noFolder,
      value: scope.mode,
      disabled: !scope.roots.length,
      onChange: event => setMode(scope.key, event.target.value),
      style: { maxWidth: "100%", minWidth: 0, fontSize: "11px", color: "var(--vscode-dropdown-foreground, inherit)", background: "var(--vscode-dropdown-background, transparent)", border: "1px solid var(--vscode-dropdown-border, currentColor)", borderRadius: "4px", padding: "2px" },
      children: [jsx("option", { key: "directory", value: "directory", children: labels.current }), jsx("option", { key: "all", value: "all", children: "All" })],
    });
  }
  function List({ original: Original, listProps }) {
    const scope = useScope();
    const atom = React.useMemo(() => useRows(listProps.threadKeys), [listProps.threadKeys]);
    const metadata = useAtom(atom);
    const rows = new Map(metadata.map(row => [row.key, row]));
    const keys = React.useMemo(() => scope.mode === "all" ? listProps.threadKeys :
      listProps.threadKeys.filter(key => belongs(rows.get(key), scope.roots)), [listProps.threadKeys, metadata, scope.mode, scope.key]);
    const secondary = key => {
      const previous = listProps.getRowSecondaryContent?.(key) ?? listProps.rowOptions?.secondaryContent;
      if (scope.mode !== "all") return previous;
      const row = rows.get(key), cwd = row?.cwd;
      const folder = cwd ? cwd.replace(/\\/g, "/").replace(/\/+$/, "").split("/").pop() || cwd : labels.unknown;
      const host = row?.hostId && row.hostId !== "local" ? row.hostId + ": " : "";
      return jsx("span", { style: { display: "flex", minWidth: 0, gap: "4px" }, children: [jsx("span", { key: "native", style: { display: "contents" }, children: previous }),
        jsx("span", { key: "folder", title: host + (cwd || labels.unknown), style: { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", opacity: 0.7 }, children: host + folder })] });
    };
    // Filter before native pagination/keyboard navigation. Native load-more is
    // retained, including when a loaded page contains no matching conversations.
    return jsx(Original, { ...listProps, threadKeys: keys, getRowSecondaryContent: secondary });
  }
  return { Controls, List, normalize, belongs, keyFor, read, setMode };
}

const MARKER = "/* codex-ui-customizer:directory-filter:v1 */";
const digest = source => createHash("sha256").update(source).digest("hex");
const within = (root, file) => {
  const relative = path.relative(root, file);
  return relative && relative !== ".." && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
};

// Deliberately narrow adapter for the inspected 26.1111.21308 bundle. A changed
// minifier/layout is unsupported until reviewed; guessing identifiers is unsafe.
function transformDirectoryFilter(source) {
  if (source.includes("codex-ui-customizer:directory-filter") || source.includes("__cucDirectory")) throw new Error("Unrecognized directory-filter customization.");
  const ast = acorn.parse(source, { ecmaVersion: "latest", sourceType: "module" });
  const functions = new Map(ast.body.filter(node => node.type === "FunctionDeclaration").map(node => [node.id.name, node]));
  const expected = {
    sZi: ["threadKeys:n", "catalogPageScope:x", "getRowSecondaryContent:d", "sidebarThreadSection.loadMoreError", "items:n", "getRowVersion:ae"],
    CXi: ["showSourceFilter:a", "sectionKind:`chats`", "sourceFilterItems:g", "sidebarElectron.newThread"],
    L_n: ["FP(t,e)"],
    FP: ["cwd:r.cwd", "hostId:r.hostId", "key:n.key"],
  };
  const checkedHashes = {
    sZi: "0a8257b0aa16a67256687f07af76e6ef3206a597340ec28a3bc09a4b66ea9e5d",
    CXi: "5257ce907720f412a3f1d3323d6f5edec567306672cc6efad26cd9b2357f6257",
    FP: "9538ec65a19b3107d4681d107427c8d1948ec13f9216e916ed852e0a287abf86",
    L_n: "6fb64a36263feeeb4456039bcbfc576a0672921baf14ed2ab83009aae42e3871",
  };
  for (const [name, fragments] of Object.entries(expected)) {
    const node = functions.get(name), body = node && source.slice(node.start, node.end);
    if (!body || !fragments.every(fragment => body.includes(fragment)) || digest(body) !== checkedHashes[name]) throw new Error(`Unsupported directory-filter adapter: ${name}.`);
  }
  if (!source.includes("Dy=U(Q,({get:e})=>oy(e,is.LOCAL_PROJECTS)??{})") ||
      !source.includes("pZi=W()") || !source.includes("_3=q()")) throw new Error("Unsupported directory-filter workspace/hooks adapter.");
  const changes = [[functions.get("sZi"), "__cucDirectoryOriginalList"], [functions.get("CXi"), "__cucDirectoryOriginalActions"]];
  let result = source;
  for (const [node, name] of changes.sort((a, b) => b[0].start - a[0].start)) {
    const original = source.slice(node.start, node.end);
    result = result.slice(0, node.start) + original.replace(`function ${node.id.name}(`, `function ${name}(`) + result.slice(node.end);
  }
  result += `\n${MARKER}
var __cucDirectoryRuntime;
function __cucDirectoryGet(){
  if(!__cucDirectoryRuntime){
    let storage;try{storage=window.localStorage}catch{}
    __cucDirectoryRuntime=(${createDirectoryFilterRuntime.toString()})(W(),q().jsx,K,L_n,()=>K(Dy),storage,window,document.documentElement.lang);
  }
  return __cucDirectoryRuntime;
}
function sZi(props){return q().jsx(__cucDirectoryGet().List,{original:__cucDirectoryOriginalList,listProps:props})}
function CXi(props){return q().jsxs("div",{style:{display:"flex",flexWrap:"wrap",alignItems:"center",gap:"4px"},children:[q().jsx(__cucDirectoryOriginalActions,props),q().jsx(__cucDirectoryGet().Controls,{})]})}
`;
  acorn.parse(result, { ecmaVersion: "latest", sourceType: "module" });
  return result;
}

class DirectoryFilterManager {
  constructor({ getExtension, storageRoot = path.join(os.homedir(), ".codex", "codex-ui-customizer", "directory-filter") }) {
    Object.assign(this, { getExtension, storageRoot });
  }
  async webviewEntry() {
    const extension = this.getExtension();
    if (!extension) throw new Error("Unsupported directory filter: Codex is not installed.");
    const root = await fs.realpath(path.join(extension.extensionPath, "webview"));
    const html = (await fs.readFile(path.join(root, "index.html"), "utf8")).replace(/<!--[\s\S]*?-->/g, "");
    const scripts = [...html.matchAll(/<script\b[^>]*\btype=["']module["'][^>]*\bsrc=["']([^"']+)["'][^>]*>/gi)];
    if (scripts.length !== 1 || !/^\.\/assets\/[\w.-]+\.js$/.test(scripts[0][1]) || /<base\b/i.test(html)) throw new Error("Unsupported directory-filter module entry.");
    const entry = await fs.realpath(path.resolve(root, scripts[0][1]));
    if (!within(root, entry)) throw new Error("Unsupported directory-filter entry path.");
    return { root, source: await fs.readFile(entry, "utf8") };
  }
  async legacyTarget() {
    const { root, source: entrySource } = await this.webviewEntry();
    const files = [];
    for (const name of await fs.readdir(path.join(root, "assets"))) {
      if (!/^app-initial-[\w-]+\.js$/.test(name) || !entrySource.includes(`./${name}`)) continue;
      const file = await fs.realpath(path.join(root, "assets", name));
      if (!within(root, file) || !(await fs.stat(file)).isFile()) throw new Error("Unsupported directory-filter asset path.");
      const source = await fs.readFile(file, "utf8");
      if (source.includes("getRowSecondaryContent:") && source.includes("sidebarElectron.flatProjectSidebar.filter.all")) files.push(file);
    }
    if (files.length !== 1) throw new Error("Unsupported directory-filter sidebar: expected one known module.");
    const file = files[0], directory = path.join(this.storageRoot, digest(file));
    return { file, directory, recordFile: path.join(directory, "original.json") };
  }
  async target({ validateCatalog = true } = {}) {
    let legacy;
    try { legacy = await this.legacyTarget(); }
    catch (error) {
      if (error.message !== "Unsupported directory-filter sidebar: expected one known module.") throw error;
      const split = await this.splitHistoryTarget();
      if (split) return split;
      throw error;
    }
    const assets = path.dirname(legacy.file), main = await fs.readFile(legacy.file, "utf8");
    const candidates = [];
    const catalogPath = `./${path.basename(legacy.file)}`;
    for (const name of await fs.readdir(assets)) {
      if (!/^header-[\w-]+\.js$/.test(name) || !main.includes(`./${name}`)) continue;
      const file = await fs.realpath(path.join(assets, name));
      if (!within(assets, file) || !(await fs.stat(file)).isFile()) throw Error("Unsupported IDE header asset path.");
      const source = await fs.readFile(file, "utf8");
      if (source.includes("header.recentTasks.seeAll") && source.includes("recent-tasks-search") && source.includes(catalogPath)) candidates.push(file);
    }
    if (candidates.length !== 1) throw Error("Unsupported IDE directory filter: expected one referenced history header.");
    const file = candidates[0], directory = path.join(this.storageRoot, digest(file));
    const target = { file, directory, recordFile: path.join(directory, "original.json"), catalogPath };
    return validateCatalog ? { ...target, catalogAdapter: this.catalogAdapter(main) } : target;
  }
  async splitHistoryTarget() {
    const { root, source } = await this.webviewEntry();
    const assets = path.join(root, "assets");
    const references = (text, prefix) => [...new Set([...text.matchAll(new RegExp(`\\./${prefix}-[\\w-]+\\.js`, "g"))].map(match => match[0]))];
    const load = ref => this.readStartupModule({ file: path.join(assets, "index.js") }, ref);
    const main = references(source, "app-main");
    if (main.length !== 1) return null;
    const runtime = references(await load(main[0]), "app-runtime");
    if (runtime.length !== 1) return null;
    const bundle = await load(runtime[0]);
    const catalogs = references(bundle, "thread-context-inputs");
    if (catalogs.length !== 1) return null;
    const headers = [];
    for (const ref of references(bundle, "header")) {
      const header = await load(ref);
      if (header.includes("header.recentTasks.seeAll") && header.includes("recent-tasks-search") && header.includes("cloudtasksQuery")) headers.push(ref);
    }
    if (headers.length !== 1) return null;
    const file = await fs.realpath(path.resolve(assets, headers[0]));
    const directory = path.join(this.storageRoot, digest(file));
    return { file, directory, recordFile: path.join(directory, "original.json"), catalogPath: catalogs[0], splitHistory: true };
  }
  catalogAdapter(main) {
    const refreshed = main.includes("db=q(Q,({get:e})=>Jy(e,$o.LOCAL_PROJECTS)??{})");
    const latest = main.includes("rb=J(Q,({get:e})=>By(e,yd.LOCAL_PROJECTS)??{})");
    const modern = main.includes("Vy=K(Q,({get:e})=>Ey(e,rm.LOCAL_PROJECTS)??{})");
    let catalogAdapter = reviewedCatalog(refreshed ? "26.1123.92249" : latest ? "26.1123" : modern ? "26.1120" : "legacy");
    try {
      if (refreshed ? !main.includes("db as tOn") : latest ? !main.includes("rb as YDn") : modern ? !main.includes("Vy as JEn") : !main.includes("Dy=U(Q,({get:e})=>oy(e,is.LOCAL_PROJECTS)??{})") || !main.includes("Dy as _yn")) throw Error("Unsupported IDE workspace catalog export.");
      if (!(refreshed ? ["W$ as jJ", "gD as iln", "_D as rln", "vD as eln"] : latest ? ["U$ as jJ", "oD as eln", "sD as $cn", "cD as Xcn"] : modern ? ["G$ as FJ", "YE as ncn", "XE as tcn", "ZE as Qsn"] : ["nH as LCt", "OE as ben", "rH as ICt", "AE as gen"]).every(fragment => main.includes(fragment))) throw Error("Unsupported IDE native pin exports.");
      // Use the value-selecting query (xbt), not the raw {value} query (Dy).
      if (!(refreshed ? ["s_ as vFn", "Nbt as zOn", "Ebt as UOn", "V_ as mPn"] : latest ? ["Yg as fFn", "Vbt as NOn", "Pbt as LOn", "j_ as cPn"] : modern ? ["zg as fPn", "xbt as MDn", "mbt as IDn", "y_ as cNn"] : ["kg as FTn", "ly as nbn", "Fmt as obn", "a_ as Pwn"]).every(fragment => main.includes(fragment))) throw Error("Unsupported IDE persistent pin exports.");
    } catch (error) {
      try { catalogAdapter = discoverCatalog(main); }
      catch { throw error; }
    }
    if (catalogAdapter && !catalogAdapter.structural) {
      const graph = discoverCatalog(main);
      catalogAdapter = { ...graph, id: catalogAdapter.id, structural: false };
    }
    return catalogAdapter;
  }
  async readOriginal(target) {
    try {
      const record = JSON.parse(await fs.readFile(target.recordFile, "utf8"));
      if (record.file !== target.file || typeof record.source !== "string" || digest(record.source) !== record.hash) throw Error("Invalid directory-filter backup.");
      return record.source;
    } catch (error) { if (error.code !== "ENOENT") throw error; }
    return fs.readFile(target.file, "utf8");
  }
  async readStartupModule(target, reference) {
    if (!/^\.\/[\w-]+\.js$/.test(reference)) throw Error("Unsupported IDE header module import.");
    const assets = path.dirname(target.file), file = await fs.realpath(path.resolve(assets, reference));
    if (!within(assets, file) || !(await fs.stat(file)).isFile()) throw Error("Unsupported IDE startup-chat module path.");
    return fs.readFile(file, "utf8");
  }
  async mixedHistorySnapshot(target, source, layout, history, startup) {
    const modules = new Map();
    const load = ref => {
      if (!modules.has(ref)) modules.set(ref, this.readStartupModule(target, ref));
      return modules.get(ref);
    };
    const dependencies = [load(target.catalogPath), load(layout.scopeFile)];
    if (startup) dependencies.push(load(layout.routerFile), load(layout.queryFile));
    const [catalog, scope, router, query] = await Promise.all(dependencies);
    validateMixedModule(scope, layout, "scope");
    const projects = mixedProjects(catalog, layout);
    if (startup) {
      validateMixedModule(router, layout, "router");
      validateMixedModule(query, layout, "query");
    }
    const adapter = {
      main: { source: { value: target.catalogPath } }, react: { source: { value: layout.routerFile } },
      exports: { projects }, query: layout.query, itemsId: layout.itemsId,
      bindings: { Zt: layout.header, Pt: layout.items, c: layout.react, y: layout.jsxImport, d: layout.location, g: layout.useProjects },
    };
    const revision = `20-mixed-history-${history}-${startup}-${digest(JSON.stringify([projects, layout.navigation])).slice(0, 16)}`;
    return this.snapshotFile({ ...target, revision, historyPopup: history }, original => {
      if (original !== source) throw Error("Mixed history original changed before generation.");
      const patched = startup ? transformStartupHeader(original, adapter, layout.navigation) : original;
      return history ? transformHistoricalHistory(patched, target.catalogPath, projects, layout) : patched;
    }, true, revision);
  }
  async startupSnapshot(target, { source, adapter, history = false, startup = true } = {}) {
    source ??= await this.readOriginal(target);
    if (source.includes("codex-ui-customizer:directory-filter")) throw Error("Unrecognized startup-chat header patch.");
    adapter ??= discoverStartupHeader(source, target.catalogPath);
    const projects = discoverStartupProjects(await this.readStartupModule(target, target.catalogPath), Boolean(adapter.historicalQuery));
    const router = await this.readStartupModule(target, adapter.react.source.value);
    let navigation;
    if (adapter.historicalQuery) {
      navigation = validateHistoricalStartupModule(router, "router");
      if (startup || history) validateHistoricalStartupModule(await this.readStartupModule(target, adapter.historicalQuery), "query");
    } else navigation = discoverNavigation(router);
    const suffix = digest(JSON.stringify([projects, navigation])).slice(0, 16);
    const revision = history ? `19-history-popup-${startup}-${suffix}` : `18-startup-only-${suffix}`;
    return this.snapshotFile({ ...target, revision, historyPopup: history }, original => {
      if (original !== source) throw Error("Startup-chat original changed before generation.");
      const patched = startup ? transformStartupHeader(original, { ...adapter, exports: { projects } }, navigation) : original;
      return history ? transformHistoricalHistory(patched, target.catalogPath, projects) : patched;
    }, true, revision);
  }
  async snapshotFile(target, transform, validate = true, revision) {
    const source = await fs.readFile(target.file, "utf8");
    let record;
    try { record = JSON.parse(await fs.readFile(target.recordFile, "utf8")); } catch (error) { if (error.code !== "ENOENT") throw error; }
    if (record && (record.file !== target.file || typeof record.source !== "string" || digest(record.source) !== record.hash)) throw new Error("Invalid directory-filter backup.");
    if (record && source === record.source && !validate) return { ...target, source, record, patched: false };
    if (!validate && !record && !source.includes("codex-ui-customizer:directory-filter")) return { ...target, source, patched: false };
    // v2 backups record the installed hash, avoiding repeated parsing while a
    // window is waiting to reload. v1 backups are verified by their frozen adapter.
    const currentHash = digest(source);
    const knownCurrent = record?.patchedHash === currentHash;
    const knownPrevious = record?.previousPatchedHash === currentHash;
    if (knownCurrent || knownPrevious) {
      const patchedSource = validate && (knownPrevious || record.revision !== revision) ? transform(record.source) : source;
      return { ...target, source, record, patchedSource, patched: true, outdated: patchedSource !== source };
    }
    const patchedSource = transform(record?.source ?? source);
    if (record && source !== record.source && source !== patchedSource) throw new Error("Directory-filter module changed since backup; refusing to overwrite it.");
    return { ...target, source, record, patchedSource, patched: source === patchedSource };
  }
  async snapshot(validate = true, { directoryFilter = true, startupChat = false } = {}) {
    const target = await this.target({ validateCatalog: false });
    let source;
    if (validate) {
      source = await this.readOriginal(target);
      const layout = discoverMixedHistory(source, Boolean(target.splitHistory), startupChat);
      if (layout) return this.mixedHistorySnapshot(target, source, layout, directoryFilter, startupChat);
      if (target.splitHistory) throw Error("Unsupported IDE split history header structure.");
    }
    if (validate && startupChat && !directoryFilter) return this.startupSnapshot(target, { source });
    if (validate && directoryFilter) {
      const historical = discoverHistoricalHeader(source, target.catalogPath);
      if (historical) return this.startupSnapshot(target, { source, adapter: historical, history: true, startup: startupChat });
      target.catalogAdapter = this.catalogAdapter(await this.readStartupModule(target, target.catalogPath));
    }
    let navigationExport;
    if (validate && startupChat) {
      // Validate the extra native router export before emitting its import.
      source ??= await this.readOriginal(target);
      const ast = acorn.parse(source, { ecmaVersion: "latest", sourceType: "module" });
      const refreshed = source.includes("t1t as Ae");
      const latest = refreshed || source.includes("e1t as De");
      let react = ast.body.find(node => node.type === "ImportDeclaration" && node.specifiers.some(spec => spec.imported?.name === (refreshed ? "_rt" : latest ? "grt" : "Ant") && spec.local.name === (refreshed ? "We" : latest ? "Xe" : "r")));
      if (!react) react = discoverHeader(source, target.catalogAdapter).react;
      if (!react) throw Error("Unsupported IDE startup-chat router import.");
      const router = await this.readStartupModule(target, react.source.value);
      navigationExport = discoverNavigation(router);
    }
    target.revision = startupChat ? `17-startup-v1-${directoryFilter}` : 17;
    if (target.catalogAdapter) target.revision += `-${digest(JSON.stringify([target.catalogAdapter.exports, navigationExport])).slice(0, 16)}`;
    return this.snapshotFile(target, source => transformHeader(source, { directoryFilter, startupChat, catalogAdapter: target.catalogAdapter, navigationExport }), validate, target.revision);
  }
  async legacySnapshot() { return this.snapshotFile(await this.legacyTarget(), transformDirectoryFilter, false); }
  async inspect(enabled, startupChat = false) {
    const selected = enabled || startupChat;
    try {
      const target = await this.snapshot(selected, { directoryFilter: enabled, startupChat });
      const legacy = target.splitHistory ? null : await this.legacySnapshot();
      const history = target.historyPopup ? "; history popup only; pins stored by the Customizer" : "";
      const sidebar = legacy ? `; legacy sidebar=${legacy.patched ? "installed (run Apply to migrate)" : "restored"}` : "";
      return { state: legacy?.patched || target.outdated ? "outdated" : target.patched ? "applied" : "unapplied", changed: false, reason: `IDE header/history: ${target.outdated ? "update available (run Apply)" : target.patched ? "installed" : "not installed"}${sidebar}; directory filter and pins=${enabled}; startup chat=${startupChat}${history}; ${target.file}` };
    } catch (error) {
      if (/Unsupported|ENOENT/.test(error.message)) {
        let reason = error.message;
        const extension = this.getExtension();
        if (selected && extension && /Unsupported/.test(error.message)) {
          const feature = startupChat ? enabled ? "IDE header customizations (startup chat / directory filter)" : "startup chat" : "the directory filter";
          reason = unsupportedStructureMessage(feature, extension.packageJSON?.version, error.message);
        }
        return { state: selected ? "unsupported" : "unapplied", changed: false, reason };
      }
      throw error;
    }
  }
  async reconcile(enabled, startupChat = false) {
    const selected = enabled || startupChat;
    let target, changed = false;
    try { target = await this.snapshot(selected, { directoryFilter: enabled, startupChat }); } catch (error) {
      if (/Unsupported|ENOENT/.test(error.message)) {
        if (!selected) {
          try {
            const legacy = await this.legacySnapshot();
            if (legacy.patched) { await this.replace(legacy, false); return { state: "reload-pending", changed: true, reason: "Legacy sidebar filter restored; IDE header is unavailable. Reload the window." }; }
          } catch (legacyError) { if (!/Unsupported|ENOENT/.test(legacyError.message)) throw legacyError; }
        }
        return this.inspect(enabled, startupChat);
      }
      throw error;
    }
    // Preflight both assets before migration. Preserve other customizations;
    // only an exactly verified v1 module may be restored.
    const legacy = target.splitHistory ? null : await this.legacySnapshot();
    try {
      if (legacy?.patched) { await this.replace(legacy, false); changed = true; }
      if (target.patched !== selected || selected && target.outdated) { await this.replace(target, selected); changed = true; }
    } catch (error) { error.changed = changed; throw error; }
    if (!changed) return this.inspect(enabled, startupChat);
    const history = target.historyPopup ? "; history popup only; pins stored by the Customizer" : "";
    const sidebar = legacy ? "; legacy sidebar restored" : "";
    return { state: "reload-pending", changed: true, reason: `IDE header/history ${selected ? "installed" : "restored"}; directory filter and pins=${enabled}; startup chat=${startupChat}${history}${sidebar}; reload the window.` };
  }
  async replace(target, enabled) {
    if (enabled) {
      await fs.mkdir(target.directory, { recursive: true });
      const record = { file: target.file, hash: target.record?.hash ?? digest(target.source), source: target.record?.source ?? target.source,
        patchedHash: digest(target.patchedSource), revision: target.revision ?? 14 };
      // Retain the previous installed hash until replacement succeeds. A window
      // closed between backup update and asset replacement can resume safely.
      if (target.patched && target.source !== target.patchedSource) record.previousPatchedHash = digest(target.source);
      if (!target.record) {
        await assertOperationLock();
        await fs.writeFile(target.recordFile, JSON.stringify(record), { flag: "wx", mode: 0o600 });
      }
      else {
        const recordTemp = `${target.recordFile}.${randomUUID()}.tmp`;
        try {
          await assertOperationLock();
          await fs.writeFile(recordTemp, JSON.stringify(record), { flag: "wx", mode: 0o600 });
          await assertOperationLock();
          await fs.rename(recordTemp, target.recordFile);
        } finally { await fs.rm(recordTemp, { force: true }); }
      }
    }
    const temporary = `${target.file}.codex-ui-${randomUUID()}.tmp`;
    try {
      await assertOperationLock();
      await fs.writeFile(temporary, enabled ? target.patchedSource : target.record.source, { flag: "wx", mode: (await fs.stat(target.file)).mode });
      if (await fs.readFile(target.file, "utf8") !== target.source) throw new Error("Directory-filter module changed before replacement.");
      await assertOperationLock();
      await fs.rename(temporary, target.file);
    } finally { await fs.rm(temporary, { force: true }); }
  }
}

module.exports = { createDirectoryFilterRuntime, transformDirectoryFilter, DirectoryFilterManager };
