"use strict";

const { assertOperationLock } = require("../../customization/operation-lock");
const { unsupportedStructureMessage } = require("../../compatibility/compatibility-message");

const fs = require("node:fs/promises");
const path = require("node:path");
const os = require("node:os");
const { createHash, randomUUID } = require("node:crypto");
const { AsyncLocalStorage } = require("node:async_hooks");
const { discoverWebview } = require("../../webview/webview-layout");
const { discoverRspackHistoryFiles } = require("./adapters/rspack-history");
const { selectHistoryAdapter, selectGeneration } = require("./adapters/generation-registry");
const { catalogAdapter } = require("./adapters/implementations/native-header");

const { createDirectoryFilterRuntime, transformDirectoryFilter } = require("./adapters/legacy-sidebar");

const digest = source => createHash("sha256").update(source).digest("hex");
const within = (root, file) => {
  const relative = path.relative(root, file);
  return relative && relative !== ".." && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
};

class DirectoryFilterManager {
  constructor({ getExtension, storageRoot = path.join(os.homedir(), ".codex", "codex-ui-customizer", "directory-filter") }) {
    Object.assign(this, { getExtension, storageRoot });
    this.discoveryFailures = new AsyncLocalStorage();
  }
  async webviewEntry(legacyOnly = true) {
    const extension = this.getExtension();
    if (!extension) throw new Error("Unsupported directory filter: Codex is not installed.");
    return discoverWebview(extension.extensionPath, { legacyOnly });
  }
  async legacyTarget(layout) {
    const { root, entry: { source: entrySource } } = layout ?? await this.webviewEntry();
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
  async target({ validateCatalog = true, discoverDependencies = true } = {}) {
    const layout = await this.webviewEntry(false);
    if (layout.kind === "rspack") return this.rspackTarget(layout, discoverDependencies);
    let legacy;
    try { legacy = await this.legacyTarget(layout); }
    catch (error) {
      if (error.message !== "Unsupported directory-filter sidebar: expected one known module.") throw error;
      const split = await this.splitHistoryTarget(layout);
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
    return validateCatalog ? { ...target, catalogAdapter: catalogAdapter(main) } : target;
  }
  async rspackTarget(layout, dependencies = true) {
    const targetFor = file => {
      const directory = path.join(this.storageRoot, digest(file));
      return { file, directory, recordFile: path.join(directory, "original.json") };
    };
    const key = digest(layout.entry.file + "\n" + layout.entry.source);
    if (this.rspackDiscovery?.key !== key || dependencies && !this.rspackDiscovery.complete) {
      const failures = this.discoveryFailures.getStore(), failureKey = key + ":" + dependencies;
      if (failures?.has(failureKey)) throw failures.get(failureKey);
      try {
        const paths = await discoverRspackHistoryFiles(layout, {
          dependencies, readOriginal: file => this.readOriginal(targetFor(file)),
        });
        this.rspackDiscovery = { key, complete: dependencies, paths };
      } catch (error) {
        // Reuse failure only within this operation's feature fallback checks.
        // A subsequent request must see changed chunks even if bootstrap is unchanged.
        if (/Unsupported|ENOENT/.test(error.message)) failures?.set(failureKey, error);
        throw error;
      }
    }
    const { history, moduleFiles } = this.rspackDiscovery.paths;
    for (const file of [...history, ...(dependencies ? moduleFiles : [])]) {
      if (await fs.realpath(file) !== file || !within(layout.root, file) || !(await fs.stat(file)).isFile())
        throw Error("Unsupported IDE Rspack module path.");
    }
    const targets = history.map(targetFor);
    return { file: targets[0].file, rspack: true, targets, moduleFiles };
  }
  async splitHistoryTarget(layout) {
    const { root, entry: { source } } = layout ?? await this.webviewEntry();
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
    if (!validate && record?.patchedHash) throw Error("Directory-filter module changed since backup; refusing to overwrite it.");
    const patchedSource = transform(record?.source ?? source);
    if (record && source !== record.source && source !== patchedSource) throw new Error("Directory-filter module changed since backup; refusing to overwrite it.");
    return { ...target, source, record, patchedSource, patched: source === patchedSource };
  }
  async snapshot(validate = true, options = {}) {
    options = { directoryFilter: true, startupChat: false, startupHighlight: true, ...options };
    options.pins ??= options.directoryFilter;
    const target = await this.target({ validateCatalog: false, discoverDependencies: validate });
    if (!validate) {
      const files = await Promise.all((target.targets ?? [target]).map(file => this.snapshotFile(file, () => { throw Error("Unrecognized directory-filter customization."); }, false)));
      const recorded = files[0]?.record?.generation;
      let generation = /^generation-[1-9]\d*$/.test(recorded ?? "") ? recorded : undefined;
      // Old backups used implementation names. Version lookup is only for
      // the status label; failure must never prevent verified restoration.
      if (!generation) {
        try { generation = selectGeneration(this.getExtension()?.packageJSON?.version).id; }
        catch { /* Restoration does not require a valid version. */ }
      }
      return { ...target, ...(target.targets ? { files, patched: files.some(file => file.patched) } : files[0]), generation };
    }
    const source = await this.readOriginal(target.targets?.[0] ?? target);
    const context = { target, source, options, validate, version: this.getExtension()?.packageJSON?.version };
    const { adapter, selection } = selectHistoryAdapter(context);
    const result = await adapter.snapshot.call(this, { ...context, selection });
    return { ...result, generation: adapter.id };
  }
  async legacySnapshot() { return this.snapshotFile(await this.legacyTarget(), transformDirectoryFilter, false); }
  async featureOperation(method, enabled, startupChat, pins, startupHighlight = true) {
    return this.discoveryFailures.run(new Map(), () =>
      this.featureOperationWithinRequest(method, enabled, startupChat, pins, startupHighlight));
  }
  async featureOperationWithinRequest(method, enabled, startupChat, pins, startupHighlight = true) {
    const disabled = { state: "unapplied", changed: false, reason: "Disabled in Settings." };
    const requested = (enabled ? 1 : 0) | (pins ? 2 : 0) | (startupChat ? 4 : 0);
    const flags = mask => [Boolean(mask & 1), Boolean(mask & 4), Boolean(mask & 2), startupHighlight];
    const combined = await this[method](...flags(requested));
    const features = { directoryFilter: disabled, pins: disabled, startupChat: disabled };
    const entries = [["directoryFilter", 1], ["pins", 2], ["startupChat", 4]];
    if (combined.state !== "unsupported") {
      for (const [name, bit] of entries) if (requested & bit) features[name] = combined;
      return { ...combined, features };
    }
    // Prefer the largest verified subset. All candidates are read-only checks;
    // the chosen combination replaces the shared header in a single operation.
    const checked = new Map([[requested, combined]]);
    let chosen = 0, supported;
    for (const mask of [7, 3, 5, 6, 1, 2, 4]) {
      if ((mask & requested) !== mask || mask === requested) continue;
      const status = await this.inspectCombined(...flags(mask));
      checked.set(mask, status);
      if (status.state !== "unsupported") { chosen = mask; supported = status; break; }
    }
    const applied = chosen ? method === "inspectCombined" ? supported : await this[method](...flags(chosen)) : combined;
    for (const [name, bit] of entries) {
      if (!(requested & bit)) continue;
      if (chosen & bit) { features[name] = applied; continue; }
      const status = checked.get(bit) ?? await this.inspectCombined(...flags(bit));
      features[name] = status.state === "unsupported" ? status : {
        state: "unsupported", changed: false,
        reason: name + " cannot be combined with the other selected features. " + combined.reason,
      };
    }
    return { ...combined, changed: applied.changed, features };
  }
  async inspect(enabled, startupChat = false, pins = enabled, startupHighlight = true) {
    return this.featureOperation("inspectCombined", enabled, startupChat, pins, startupHighlight);
  }
  async reconcile(enabled, startupChat = false, pins = enabled, startupHighlight = true) {
    return this.featureOperation("reconcileCombined", enabled, startupChat, pins, startupHighlight);
  }
  async inspectCombined(enabled, startupChat = false, pins = enabled, startupHighlight = true) {
    const selected = enabled || pins || startupChat;
    try {
      const target = await this.snapshot(selected, { directoryFilter: enabled, pins, startupChat, startupHighlight });
      const legacy = target.splitHistory || target.rspack ? null : await this.legacySnapshot();
      const historySurface = target.rspack ? "history popup and home list" : "history popup only";
      const history = target.historyPopup ? `; ${historySurface}; pins stored by the Customizer` : "";
      const sidebar = legacy ? `; legacy sidebar=${legacy.patched ? "installed (run Apply to migrate)" : "restored"}` : "";
      return { adapter: target.generation, state: legacy?.patched || target.outdated ? "outdated" : target.patched ? "applied" : "unapplied", changed: false, reason: `IDE header/history: ${target.outdated ? "update available (run Apply)" : target.patched ? "installed" : "not installed"}${sidebar}; directory filter=${enabled}; pins=${pins}; startup chat=${startupChat}${history}; ${target.file}; adapter=${target.generation ?? "unresolved"}${target.variant ? `; variant=${target.variant}` : ""}` };
    } catch (error) {
      if (/Unsupported|ENOENT/.test(error.message)) {
        let reason = error.message;
        const extension = this.getExtension();
        if (selected && extension && /Unsupported/.test(error.message)) {
          const feature = [enabled && "directory filtering", pins && "pins", startupChat && "startup chat"].filter(Boolean).join(" / ");
          reason = unsupportedStructureMessage(feature, extension.packageJSON?.version, error.message);
        }
        return { state: selected ? "unsupported" : "unapplied", changed: false, reason };
      }
      throw error;
    }
  }
  async reconcileCombined(enabled, startupChat = false, pins = enabled, startupHighlight = true) {
    const selected = enabled || pins || startupChat;
    let target, changed = false;
    try { target = await this.snapshot(selected, { directoryFilter: enabled, pins, startupChat, startupHighlight }); } catch (error) {
      if (/Unsupported|ENOENT/.test(error.message)) {
        if (!selected) {
          try {
            const legacy = await this.legacySnapshot();
            if (legacy.patched) { await this.replace(legacy, false); return { state: "reload-pending", changed: true, reason: "Legacy sidebar filter restored; IDE header is unavailable. Reload the window." }; }
          } catch (legacyError) { if (!/Unsupported|ENOENT/.test(legacyError.message)) throw legacyError; }
        }
        return this.inspectCombined(enabled, startupChat, pins, startupHighlight);
      }
      throw error;
    }
    // Preflight both assets before migration. Preserve other customizations;
    // only an exactly verified v1 module may be restored.
    const legacy = target.splitHistory || target.rspack ? null : await this.legacySnapshot();
    try {
      if (legacy?.patched) { await this.replace(legacy, false); changed = true; }
      for (const file of target.files ?? [target]) {
        if (file.patched === selected && !(selected && file.outdated)) continue;
        await this.replace({ ...file, revision: target.revision, generation: target.generation }, selected);
        changed = true;
      }
    } catch (error) { error.changed = changed; throw error; }
    if (!changed) return this.inspectCombined(enabled, startupChat, pins, startupHighlight);
    const historySurface = target.rspack ? "history popup and home list" : "history popup only";
    const history = target.historyPopup ? `; ${historySurface}; pins stored by the Customizer` : "";
    const sidebar = legacy ? "; legacy sidebar restored" : "";
    return { adapter: target.generation, state: "reload-pending", changed: true, reason: `IDE header/history ${selected ? "installed" : "restored"}; directory filter=${enabled}; pins=${pins}; startup chat=${startupChat}${history}${sidebar}; reload the window.` };
  }
  async replace(target, enabled) {
    if (enabled) {
      await fs.mkdir(target.directory, { recursive: true });
      const record = { file: target.file, hash: target.record?.hash ?? digest(target.source), source: target.record?.source ?? target.source,
        patchedHash: digest(target.patchedSource), revision: target.revision ?? 14, generation: target.generation };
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
