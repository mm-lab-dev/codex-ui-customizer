"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const vm = require("node:vm");
const { loadExtension } = require("./helpers/extension-host");
const { discoverWebview } = require("../src/webview/webview-layout");
const { analyze, transform } = require("../src/features/file-links/file-link-transform");
const { discoverRspackHistoryFiles } = require("../src/features/history/adapters/rspack-history");
const { createHistoryBridge } = require("../src/features/history/adapters/historical-history-header");
const { mountHistoryControls } = require("../src/features/history/runtime/history-dom");
const { createHistoryUI } = require("../src/features/history/runtime/history-ui");
const { DirectoryFilterManager } = require("../src/features/history/directory-filter");

test("the original pin UI retains host-aware pins saved by the popup UI", () => {
  const key = "codex-ui-customizer.history-popup.v1.pins";
  const values = new Map([[key, JSON.stringify([
    JSON.stringify(["remote", "same-id"]), JSON.stringify([null, "cloud"]),
  ])]]);
  const react = {
    createContext: () => ({}),
    useSyncExternalStore: (_, read) => read(),
    useMemo: callback => callback(),
  };
  let usePins;
  createHistoryUI(react, null, () => ({}), (_, __, hook) => { usePins = hook; return {}; }, "", {},
    { documentElement: { lang: "ja" } }, {
      localStorage: { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) },
      addEventListener() {},
    });
  assert.deepEqual(usePins().data.threadIdsByHostId.remote, ["same-id"]);
  assert.equal(usePins().set({ hostId: "local", conversationId: "same-id" }, true), true);
  assert.deepEqual(usePins().data.threadIdsByHostId.local, ["same-id"]);
  assert.equal(JSON.parse(values.get(key)).length, 3);
  assert.equal(usePins().set({ hostId: "remote", conversationId: "same-id" }, false), true);
  assert.deepEqual(usePins().data.threadIdsByHostId.local, ["same-id"]);
  assert.equal(usePins().data.threadIdsByHostId.remote, undefined);
  values.set(key, "invalid");
  assert.equal(usePins().error, true);
  assert.equal(usePins().set({ hostId: "local", conversationId: "another" }, true), false);
  assert.equal(values.get(key), "invalid");
});

test("the history popup provides its control slots before workspace data is available", () => {
  const native = () => {};
  const react = {
    createContext: () => ({ Provider: Symbol("workspace provider") }),
    useMemo: callback => callback(),
    useEffect() {},
  };
  const jsx = (type, props) => ({ type, props });
  const bridge = createHistoryBridge(react, jsx, () => assert.fail("Workspace module is not loaded"));
  const { props: { children: popup } } = bridge.PopupWithoutWorkspace({ native, props: {} });
  assert.equal(popup.props["data-cuc-history-workspace"], "false");
  const [controls, history] = popup.props.children;
  assert.ok(Object.hasOwn(controls.props, "data-cuc-history-controls"));
  assert.equal(history.type, native);
});

test("Rspack history finds its owned popup even when a foreign history search is visible", () => {
  const toolbar = {
    firstElementChild: {},
    querySelectorAll: () => [],
    querySelector: () => ({ textContent: "" }),
    replaceChildren() { this.cleared = true; },
  };
  const popup = {
    dataset: {},
    querySelectorAll: selector => selector === ":scope > [data-cuc-history-controls]" ? [toolbar] : [],
  };
  const search = root => ({
    closest: selector => selector === "[data-cuc-history-popup]" ? root : null,
    getClientRects: () => [{}],
  });
  const ownedSearches = [search(popup)];
  const document = {
    documentElement: { lang: "en" },
    querySelectorAll: selector => selector === '[data-cuc-history-popup] input[id="recent-tasks-search"]'
      ? ownedSearches
      : [...ownedSearches, search(null)],
  };
  const window = {
    localStorage: { getItem: () => null },
    getComputedStyle: () => ({ visibility: "visible" }),
    MutationObserver: class { observe() {} disconnect() {} },
    addEventListener() {},
    removeEventListener() {},
  };
  mountHistoryControls(document, window)();
  assert.equal(toolbar.cleared, undefined);
  mountHistoryControls(document, window, { ownedPopupOnly: true })();
  assert.equal(toolbar.cleared, true);
  toolbar.cleared = false;
  ownedSearches.push(search({}));
  mountHistoryControls(document, window, { ownedPopupOnly: true })();
  assert.equal(toolbar.cleared, false);
});

test("the home list filters the full set before the native recent-chat limit", () => {
  let mode = "directory";
  const roots = ["c:/repo"];
  const react = {
    createContext: () => ({ Provider: Symbol("workspace") }),
    useContext: () => roots,
    useMemo: callback => callback(),
    useState: initialize => [initialize()],
    useEffect() {},
  };
  const window = { localStorage: { getItem: () => mode } };
  const jsx = (type, props) => ({ type, props });
  const bridge = createHistoryBridge(react, jsx, null, null, null, window, "inline");
  const item = (id, cwd) => ({ conversation: { hostId: "local", conversationId: id, cwd } });
  const items = [
    item("outside-1", "c:/repo-other"),
    item("outside-2", "c:/other"),
    { kind: "remote", task: { id: "cloud-chat" } },
    item("inside", "C:/repo/sub"),
    { pendingThreadStart: {} },
  ];
  const native = () => {};
  const { props: { children: root } } = bridge.PopupWithoutWorkspace({
    native, props: { mergedTasks: items }, projects: { work: { rootPaths: roots } },
  });
  assert.ok(Object.hasOwn(root.props, "data-cuc-history-inline"));
  const list = root.props.children[1];
  const filtered = list.type(list.props);
  assert.equal(filtered.type, native);
  assert.deepEqual(filtered.props.mergedTasks, items.slice(3));
  mode = "all";
  assert.equal(list.type(list.props).props.mergedTasks, items);
});

async function setup(t) {
  const root = await fs.mkdtemp(path.join(__dirname, ".tmp-rspack-"));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const assets = path.join(root, "webview", "assets");
  await fs.mkdir(assets, { recursive: true });
  const bootstrap = 'const runtime = {}; runtime.miniCssF = id => id + ".css"; let peer = {}; import * as chunks from "./vendor.other.js"; peer = chunks; export {runtime as __webpack_require__, peer as __rspack_esm_ids};';
  const vendor = "export const __rspack_esm_ids=[131]; export const __webpack_modules__={};";
  const html = '<!doctype html><html><head><script type="module" src="./assets/vendor.other.js"></script><script src="./assets/boot.renamed.js" type="module"></script></head><body></body></html>\n';
  await fs.writeFile(path.join(assets, "boot.renamed.js"), bootstrap);
  await fs.writeFile(path.join(assets, "vendor.other.js"), vendor);
  await fs.writeFile(path.join(assets, "async.css"), "body {}\n");
  const htmlFile = path.join(root, "webview", "index.html");
  await fs.writeFile(htmlFile, html);
  return { root, assets, bootstrap, vendor, html, htmlFile };
}

test("Rspack uses the executable bootstrap and applies its own CSS exactly once", async t => {
  const { root, assets, bootstrap, vendor, html, htmlFile } = await setup(t);
  const layout = await discoverWebview(root);
  assert.equal(layout.kind, "rspack");
  assert.equal(path.basename(layout.entry.file), "boot.renamed.js");
  const host = await loadExtension(root, false, { settings: { "plainTextPaste.enabled": true } });
  t.after(host.dispose);
  const applied = await host.commands.get("codexUiCustomizer.apply")();
  assert.equal(applied.css.state, "applied");
  assert.equal(applied.plainTextPaste.state, "reload-pending");
  assert.equal((await host.commands.get("codexUiCustomizer.apply")()).changed, false);
  const patched = await fs.readFile(htmlFile, "utf8");
  assert.equal(patched.split('id="codex-ui-customizer-message-style"').length, 2);
  assert.match(await fs.readFile(layout.entry.file, "utf8"), /plain-text-paste:start/);
  assert.equal(await fs.readFile(path.join(assets, "vendor.other.js"), "utf8"), vendor);
  assert.equal(await fs.readFile(path.join(assets, "async.css"), "utf8"), "body {}\n");
  await host.commands.get("codexUiCustomizer.remove")();
  assert.equal(await fs.readFile(layout.entry.file, "utf8"), bootstrap);
  assert.equal(await fs.readFile(htmlFile, "utf8"), html);
});

test("Rspack rejects a listed module without a dependency edge from the bootstrap", async t => {
  const { root, assets, html, htmlFile, vendor } = await setup(t);
  await fs.writeFile(path.join(assets, "decoy.js"), vendor);
  await fs.writeFile(htmlFile, html.replace("</head>", '<script type="module" src="./assets/decoy.js"></script></head>'));
  await assert.rejects(discoverWebview(root), /unique Rspack bootstrap/);
});

test("startup discovery follows the current chunk table and ignores unreferenced history copies", async t => {
  const { root, assets, bootstrap } = await setup(t);
  const asyncDir = path.join(assets, "async");
  await fs.mkdir(asyncDir);
  const files = { 11: "start", 47: "history-one", 241: "history-two", 792: "unreferenced" };
  const loader = [
    'var modules={launch(e,t,r){r.e(11)}}, result;',
    'runtime.m=modules;',
    'runtime.u=id=>`assets/async/${id}.${(' + JSON.stringify(files) + ')[id]}.js`;',
    'runtime.O(void 0,[131],()=>result=runtime("launch"));',
  ].join("\n");
  await fs.writeFile(path.join(assets, "boot.renamed.js"), bootstrap + "\n" + loader);
  await fs.writeFile(path.join(asyncDir, "11.start.js"), "export function start(require){require.e(47);require.e(241)}");
  for (const id of [47, 241, 792]) {
    await fs.writeFile(path.join(asyncDir, `${id}.${files[id]}.js`), 'export const labels=["localConversations","mergedTasks","open-recent-tasks-menu"];');
  }
  const found = await discoverRspackHistoryFiles(await discoverWebview(root));
  assert.deepEqual(found.history.map(file => path.basename(file)), ["47.history-one.js", "241.history-two.js"]);
});

test("failed history discovery is shared across feature fallbacks and refreshed on the next request", async t => {
  const { root, assets, bootstrap } = await setup(t);
  await fs.mkdir(path.join(assets, "async"));
  await fs.writeFile(path.join(assets, "boot.renamed.js"), bootstrap + '\nvar modules={launch(e,t,r){r.e(1)}};runtime.m=modules;runtime.u=id=>`assets/async/${id}.${({1:"one"})[id]}.js`;runtime.O(void 0,[1],()=>runtime("launch"));');
  const file = path.join(assets, "async/1.one.js");
  await fs.writeFile(file, "export const unrelated=true;");
  const layout = await discoverWebview(root), manager = new DirectoryFilterManager({ getExtension: () => null });
  const readFile = fs.readFile;
  let reads = 0;
  t.mock.method(fs, "readFile", async (...args) => { if (args[0] === file) reads++; return readFile(...args); });
  manager.inspectCombined = async () => {
    try { await manager.rspackTarget(layout, false); return { state: "unapplied" }; }
    catch (error) { return { state: "unsupported", reason: error.message }; }
  };
  assert.equal((await manager.inspect(true, true, true)).state, "unsupported");
  assert.equal(reads, 1);
  await fs.writeFile(file, 'export const labels=["localConversations","mergedTasks","open-recent-tasks-menu"];');
  assert.equal((await manager.inspect(true, true, true)).state, "unapplied");
  assert.equal(reads, 2);
});

test("new file-link handler preserves the native opener and rejects an unverified file predicate", async () => {
  const modern = `var api=require("vscode"), settings=require("vscode");
    function check(type){return(type&settings.FileType.File)!==0}
    var Service=class{async open({path:p,line:raw,column:col,cwd:cwd,target:target}){
      let fileManager=target==="fileManager",line=typeof raw=="number"?raw:void 0,column=typeof col=="number"?col:1,
      apply=async uri=>{try{if(fileManager)return await api.commands.executeCommand("revealFileInOS",uri),!0;if(line==null&&!/\\.vsix$/i.test(uri.path)){let info=await api.workspace.fs.stat(uri);return check(info.type)?(await api.commands.executeCommand("vscode.open",uri,{preview:!1}),!0):!1}let doc=await api.workspace.openTextDocument(uri),position=new api.Position(Math.max(0,(line??1)-1),Math.max(0,column-1)),selection=line==null?void 0:new api.Range(position,position);return await api.window.showTextDocument(doc,{preview:!1,selection:selection}),!0}catch{return!1}};
      return apply(p)
    }};`;
  assert.equal(analyze(modern).kind, "unpatched");
  const patched = transform(modern);
  assert.equal(analyze(patched).kind, "managed");
  assert.match(patched, /executeCommand\("revealInExplorer"/);
  assert.ok(patched.includes('executeCommand("vscode.open",uri,{preview:!1})'));
  assert.equal(analyze(modern.replace("FileType.File", "FileType.Directory")).kind, "unsupported");

  const calls = [];
  const api = {
    FileType: { File: 1, Directory: 2 },
    commands: { executeCommand: async name => calls.push(name) },
    workspace: {
      fs: { stat: async () => ({ type: 1 }) },
      getConfiguration: () => ({ get: () => ["txt"] }),
      openTextDocument: async () => { calls.push("openTextDocument"); },
    },
    window: { showTextDocument: async (_, options) => calls.push(options.selection.start) },
    Position: class { constructor(line, column) { Object.assign(this, { line, column }); } },
    Range: class { constructor(start) { this.start = start; } },
  };
  const service = vm.runInNewContext(patched + "\nnew Service()", { require: () => api });
  assert.equal(await service.open({ path: { path: "/project/media.png" } }), true);
  assert.deepEqual(calls.splice(0), ["vscode.open", "revealInExplorer"]);
  assert.equal(await service.open({ path: { path: "/project/notes.txt" } }), true);
  assert.deepEqual(calls.splice(0), ["vscode.open"]);
  assert.equal(await service.open({ path: { path: "/project/notes.txt" }, line: 4, column: 2 }), true);
  assert.deepEqual(calls.splice(0).map(call => typeof call === "string" ? call : [call.line, call.column]), ["openTextDocument", [3, 1]]);
});
