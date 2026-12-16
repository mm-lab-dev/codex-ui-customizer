"use strict";

// Frozen sidebar implementation, retained only for verified backup migration.
const acorn = require("acorn");
const { createHash } = require("node:crypto");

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


module.exports = { createDirectoryFilterRuntime, transformDirectoryFilter };
