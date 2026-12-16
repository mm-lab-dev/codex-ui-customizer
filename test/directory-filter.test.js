"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const acorn = require("acorn");
const { fixture } = require("./helpers/file-links");
const { loadExtension } = require("./helpers/extension-host");
const { createDirectoryFilterRuntime, transformDirectoryFilter, DirectoryFilterManager } = require("../src/features/history/directory-filter");
const { transformHeader } = require("../src/features/history/adapters/directory-filter-header");

const sourcePromise = fs.readFile(path.join(__dirname, "fixtures", "codex-directory-filter.txt"), "utf8");
const headerPromise = fs.readFile(path.join(__dirname, "fixtures", "codex-ide-header.txt"), "utf8");

test("26.1123.92249 uses reviewed row identity, full thread state and selected pin values", async () => {
  const source = await fs.readFile(path.join(__dirname, "fixtures/codex-ide-header-26.1123.92249.txt"), "utf8");
  const result = transformHeader(source, { startupChat: true });
  for (const fragment of ["pR as __cucDirectoryNativeRow", "tOn as __cucDirectoryProjects", "zOn as __cucDirectoryStateQuery",
    "UOn as __cucDirectoryUpdateState", "rln as __cucDirectoryInitPins", "eln as __cucDirectoryPinHost",
    "const current=K(Ae,{threadId:conversationId,hostId})", "const conversationId=ve(id)", "cz as __cucStartupNavigate"])
    assert.ok(result.includes(fragment), fragment);
  assert.ok(result.includes(createHeaderFactorySource()));
  const catalog = await fs.readFile(path.join(__dirname, "fixtures/codex-ide-catalog-26.1123.92249.txt"), "utf8");
  const ast = acorn.parse(catalog, { ecmaVersion: "latest", sourceType: "module" });
  const initializer = ast.body.find(node => node.id?.name === "Xy");
  const selector = ast.body.find(node => node.id?.name === "Obt");
  const noop = () => {};
  const context = { e: fn => fn, Q: {}, $o: {}, qg: {}, nm: () => ({ raw: true }), K: (_, select) => ({ select }), Hp: noop,
    n1e: noop, W: noop, hi: noop, u_: noop, c_: noop, Tbt: noop, $: noop, Jg: noop, Ky: noop, kbt: (_, value) => value, Kn: noop };
  const queries = require("node:vm").runInNewContext(`var Yy,Nbt;${catalog.slice(selector.start, selector.end)};${catalog.slice(initializer.start, initializer.end)};Xy();({raw:Yy,selected:Nbt})`, context);
  const pins = require("../src/features/history/runtime/persistent-pin-state").createPersistentPinState();
  const row = { conversationId: "saved", hostId: "local" };
  for (const value of [null, pins.update(null, row, true), pins.update(null, row, false)]) {
    const raw = { data: { value }, isPending: false, isError: false };
    const get = atom => atom === queries.raw ? raw : atom.select(pins.key, { get });
    assert.equal(get(queries.selected).data, value ?? undefined);
    assert.equal(pins.read(raw.data).error, true);
    assert.equal(pins.read(get(queries.selected).data).error, undefined);
  }
  assert.throws(() => transformHeader(source.replace("grt as q", "Changed as q")), /Unsupported/);
  assert.throws(() => transformHeader(source.replace("View all ({total})", "Changed upstream")), /Unsupported/);
});

test("26.1123 adapter uses reviewed native row, full thread state and value-selecting pin query", async () => {
  const source = await fs.readFile(path.join(__dirname, "fixtures/codex-ide-header-26.1123.txt"), "utf8");
  const result = transformHeader(source, { startupChat: true });
  acorn.parse(result, { ecmaVersion: "latest", sourceType: "module" });
  assert.ok(result.includes("pR as __cucDirectoryNativeRow"));
  assert.ok(result.includes("YDn as __cucDirectoryProjects"));
  assert.ok(result.includes("NOn as __cucDirectoryStateQuery"));
  assert.ok(result.includes("LOn as __cucDirectoryUpdateState"));
  assert.ok(result.includes("const current=q(De,{threadId:conversationId,hostId})"));
  assert.ok(result.includes("cz as __cucStartupNavigate"));
  assert.ok(result.includes(createHeaderFactorySource()));
  const catalog = await fs.readFile(path.join(__dirname, "fixtures/codex-ide-catalog-26.1123.txt"), "utf8");
  const ast = acorn.parse(catalog, { ecmaVersion: "latest", sourceType: "module" });
  const initializer = ast.body.find(node => node.id?.name === "Hy");
  const exported = ast.body.filter(node => node.type === "ExportNamedDeclaration").flatMap(node => node.specifiers).find(spec => spec.exported.name === "NOn");
  const noop = () => {};
  const context = { e: fn => fn, Q: {}, yd: {}, Fg: {}, Qp: () => ({ raw: true }), up: (_, select) => ({ select }), Vp: noop,
    n1e: noop, K: noop, Qi: noop, Qg: noop, Xg: noop, Nbt: noop, $: noop, Ig: noop, Ry: noop, Ibt: (_, value) => value };
  const queries = require("node:vm").runInNewContext(`var Vy,Vbt;${catalog.slice(initializer.start, initializer.end)};Hy();({raw:Vy,selected:${exported.local.name}})`, context);
  const pins = require("../src/features/history/runtime/persistent-pin-state").createPersistentPinState();
  for (const value of [null, { pins: [{ conversationId: "saved", hostId: "local" }] }]) {
    const raw = { data: { value }, isPending: false, isError: false };
    const get = atom => atom === queries.raw ? raw : atom.select(pins.key, { get });
    assert.equal(get(queries.selected).data, value);
    assert.equal(pins.read(raw.data).error, true, "the raw envelope must not reach the saved-pin decoder");
  }
  assert.throws(() => transformHeader(source.replace("View all ({total})", "Changed upstream")), /Unsupported/);
});

test("26.1120 reviewed header transforms with native bindings and rejects upstream edits", async () => {
  const source = await fs.readFile(path.join(__dirname, "fixtures", "codex-ide-header-26.1120.txt"), "utf8");
  const result = transformHeader(source);
  acorn.parse(result, { ecmaVersion: "latest", sourceType: "module" });
  assert.ok(result.includes("NR as __cucDirectoryNativeRow"));
  assert.ok(result.includes("function Mt(items)"));
  assert.ok(result.includes("function dt(props)"));
  assert.ok(result.includes("function Rt(props)"));
  assert.ok(result.includes("JEn as __cucDirectoryProjects"));
  assert.ok(result.includes("IDn as __cucDirectoryUpdateState"));
  assert.ok(result.includes("MDn as __cucDirectoryStateQuery"));
  assert.ok(!result.includes("jDn as __cucDirectoryStateQuery"));
  assert.ok(result.includes("const scope=x(q),query=k(__cucDirectoryPinsQuery)"));
  assert.ok(result.includes("const current=S(j,{threadId:conversationId,hostId})"));
  assert.ok(result.includes("const location=p(),match=s(\"/local/:conversationId\"),scope=x(q)"));
  assert.ok(result.includes("const conversationId=N(id)"));
  assert.ok(result.includes(createHeaderFactorySource()));
  assert.throws(() => transformHeader(source.replace("items-center gap-1", "items-center gap-2")), /Unsupported/);
  assert.throws(() => transformHeader(source.replace("Ant as r", "Changed as r")), /Unsupported/);
  assert.throws(() => transformHeader(result), /Unrecognized/);
});

function createHeaderFactorySource() {
  return require("../src/features/history/adapters/directory-filter-header").createHeaderDirectoryFilter.toString();
}

test("native bulk unpin reads all saved IDs, deduplicates hosts and verifies the result", async () => {
  const transformed = transformHeader(await headerPromise);
  const ast = acorn.parse(transformed, { ecmaVersion: "latest", sourceType: "module" });
  const node = ast.body.find(node => node.id?.name === "__cucDirectoryUsePins");
  let data = { threadIds: ["visible"], threadIdsByHostId: { local: ["visible"], remote: ["hidden"] } };
  const calls = [];
  let reject = false, retain = false;
  const context = {
    w: () => ({}), Fe: {}, g: () => ({ data }), C: () => ({}),
    c: () => ({ useMemo: fn => fn(), useCallback: fn => fn, useSyncExternalStore: () => ({}) }),
    __cucDirectoryPinsQuery: {}, __cucDirectoryStateQuery: {},
    __cucDirectoryPersistedPins: require("../src/features/history/runtime/persistent-pin-state").createPersistentPinState(),
    __cucDirectoryPinRefresh: { getSnapshot() {} }, __cucDirectoryNoPinRefresh() {},
    __cucDirectoryPinHost() {}, __cucDirectoryAwaitRpc: value => Promise.resolve(value),
    __cucDirectoryBridge: { pinnedThreads: { list: async () => data } },
    __cucDirectorySetPin: async (_, id, pinned) => {
      calls.push([id, pinned]);
      if (reject) return false;
      if (!retain) data = { threadIds: data.threadIds.filter(value => value !== id),
        threadIdsByHostId: Object.fromEntries(Object.entries(data.threadIdsByHostId).map(([host, ids]) => [host, ids.filter(value => value !== id)])) };
      return true;
    },
  };
  const usePins = require("node:vm").runInNewContext(`(${transformed.slice(node.start, node.end)})`, context);
  assert.equal(await usePins().clear(), true);
  assert.deepEqual(calls, [["visible", false], ["hidden", false]]);
  data = { threadIds: ["remaining"], threadIdsByHostId: {} };
  reject = true;
  assert.equal(await usePins().clear(), false);
  reject = false; retain = true;
  assert.equal(await usePins().clear(), false, "a successful action without confirmed removal cannot report success");
});

test("26.1120 pin reads use the real value-selecting query for empty and saved state", async () => {
  const source = await fs.readFile(path.join(__dirname, "fixtures", "codex-ide-catalog-26.1120.txt"), "utf8");
  const ast = acorn.parse(source, { ecmaVersion: "latest", sourceType: "module" });
  const functions = ["Oy", "gbt", "_bt"].map(name => {
    const node = ast.body.find(node => node.id?.name === name);
    return source.slice(node.start, node.end);
  }).join("\n");
  const bindings = ast.body.filter(node => node.type === "ExportNamedDeclaration").flatMap(node => node.specifiers);
  const header = transformHeader(await fs.readFile(path.join(__dirname, "fixtures", "codex-ide-header-26.1120.txt"), "utf8"));
  const headerAst = acorn.parse(header, { ecmaVersion: "latest", sourceType: "module" });
  const imported = headerAst.body.filter(node => node.type === "ImportDeclaration").flatMap(node => node.specifiers)
    .find(spec => spec.local.name === "__cucDirectoryStateQuery").imported.name;
  const selectedName = bindings.find(spec => spec.exported.name === imported).local.name;
  const noop = () => {};
  const context = { e: fn => fn, Q: {}, rm: {}, Tg: {}, Bi: () => ({ raw: true }), H: (_, select) => ({ select }), Hr: noop,
    Sy: noop, mde: noop, ln: noop, Y: noop, mc: noop, Hg: noop, Bg: noop, lbt: noop, $: noop, Eg: noop, wy: noop };
  const queries = require("node:vm").runInNewContext(`var Dy,bbt,xbt,Sbt,ybt;${functions};Oy();({raw:Dy,selected:${selectedName}})`, context);
  const pins = require("../src/features/history/runtime/persistent-pin-state").createPersistentPinState();
  const row = { conversationId: "one", hostId: "local" };
  for (const value of [null, pins.update(null, row, true), pins.update(null, row, false)]) {
    const raw = { data: { value }, isPending: false, isError: false };
    const get = atom => atom === queries.raw ? raw : atom.select(pins.key, { get });
    const selected = get(queries.selected);
    assert.equal(selected.data, value ?? undefined);
    assert.equal(pins.read(raw.data).error, true, "raw query envelope must reproduce the reported failure");
    assert.equal(pins.read(selected.data).error, undefined);
    assert.equal(pins.read(selected.data).data.threadIds.includes(row.conversationId), value?.pins.length > 0);
  }
});

test("26.1120 revision 9 upgrades the pin query binding and still restores original assets", async t => {
  const f = await setup(t);
  const header = await fs.readFile(path.join(__dirname, "fixtures", "codex-ide-header-26.1120.txt"), "utf8");
  const old = await fs.readFile(path.join(__dirname, "fixtures", "codex-ide-header-26.1120-v9.txt"), "utf8");
  const catalog = await fs.readFile(path.join(__dirname, "fixtures", "codex-ide-catalog-26.1120.txt"), "utf8");
  const main = path.join(path.dirname(f.sidebar), "app-initial-31f2b6f9e90d.js");
  await fs.writeFile(path.join(path.dirname(f.sidebar), "index.js"), 'const deps=["./app-initial-31f2b6f9e90d.js"];');
  await fs.writeFile(main, catalog);
  await fs.writeFile(f.sidebar, old);
  const target = await f.manager.target(), hash = value => require("node:crypto").createHash("sha256").update(value).digest("hex");
  await fs.mkdir(target.directory, { recursive: true });
  await fs.writeFile(target.recordFile, JSON.stringify({ file: target.file, source: header, hash: hash(header), patchedHash: hash(old), revision: 9 }));
  assert.equal((await f.manager.inspect(true)).state, "outdated");
  assert.equal((await f.manager.reconcile(true)).state, "reload-pending");
  const updated = await fs.readFile(f.sidebar, "utf8");
  assert.ok(updated.includes("MDn as __cucDirectoryStateQuery"));
  assert.ok(updated.includes("directory-filter:ide-header:v17"));
  assert.equal((await f.manager.reconcile(true)).changed, false);
  await f.manager.reconcile(false);
  assert.equal(await fs.readFile(f.sidebar, "utf8"), header);
});

test("26.1120 manager applies, is idempotent, restores exactly and follows renamed catalog exports", async t => {
  const f = await setup(t);
  const header = await fs.readFile(path.join(__dirname, "fixtures", "codex-ide-header-26.1120.txt"), "utf8");
  const catalog = await fs.readFile(path.join(__dirname, "fixtures", "codex-ide-catalog-26.1120.txt"), "utf8");
  const main = path.join(path.dirname(f.sidebar), "app-initial-31f2b6f9e90d.js");
  await fs.writeFile(path.join(path.dirname(f.sidebar), "index.js"), 'const deps=["./app-initial-31f2b6f9e90d.js"];');
  await fs.writeFile(main, catalog);
  await fs.writeFile(f.sidebar, header);
  assert.equal((await f.manager.reconcile(true)).state, "reload-pending");
  assert.equal((await f.manager.inspect(true)).state, "applied");
  assert.equal((await f.manager.reconcile(true)).changed, false);
  assert.equal((await f.manager.reconcile(false)).state, "reload-pending");
  assert.equal(await fs.readFile(f.sidebar, "utf8"), header);
  assert.equal(await fs.readFile(main, "utf8"), catalog);
  await fs.writeFile(main, catalog.replace("Vy as JEn", "Vy as Changed"));
  assert.equal((await f.manager.reconcile(true)).state, "reload-pending");
  assert.ok((await fs.readFile(f.sidebar, "utf8")).includes("Changed as __cucDirectoryProjects"));
  await f.manager.reconcile(false);
  await fs.writeFile(main, catalog.replace("mbt as IDn", "mbt as Changed"));
  assert.equal((await f.manager.reconcile(true)).state, "reload-pending");
  assert.ok((await fs.readFile(f.sidebar, "utf8")).includes("Changed as __cucDirectoryUpdateState"));
  await f.manager.reconcile(false);
  assert.equal(await fs.readFile(f.sidebar, "utf8"), header);
});
function runtime({ roots = ["C:\\src\\one"], storage = new Map(), blockedStorage = false, language = "ja", rows = [] } = {}) {
  const events = new Map();
  const api = createDirectoryFilterRuntime({ useMemo: fn => fn(), useSyncExternalStore: (_, read) => read() },
    (type, props) => ({ type, props }), atom => atom, () => rows, () => ({ workspace: { rootPaths: roots } }),
    { getItem: key => { if (blockedStorage) throw Error("blocked"); return storage.get(key); }, setItem: (key, value) => { if (blockedStorage) throw Error("blocked"); storage.set(key, value); } },
    { addEventListener: (name, listener) => events.set(name, listener) }, language);
  return { ...api, storage, roots, events };
}

test("directory matching respects path boundaries, Windows case, POSIX case and execution hosts", () => {
  const r = runtime();
  const windows = [r.normalize("C:\\SRC\\one\\")];
  for (const cwd of ["c:/src/ONE", "C:\\src\\one\\sub"]) assert.equal(r.belongs({ cwd, hostId: "local" }, windows), true);
  for (const cwd of ["C:/src/one-more", "C:/src/two", null, "relative/path"]) assert.equal(r.belongs({ cwd, hostId: "local" }, windows), false);
  for (const hostId of ["ssh:dev", "durable", undefined]) assert.equal(r.belongs({ cwd: "C:/src/one", hostId }, windows), false);
  assert.equal(r.belongs({ cwd: "/work/One/sub", hostId: "local" }, ["/work/One"]), true);
  assert.equal(r.belongs({ cwd: "/work/one", hostId: "local" }, ["/work/One"]), false);
  assert.equal(r.belongs({ cwd: "/work/one", hostId: "local" }, ["/"]), true);
  assert.equal(r.belongs({ cwd: "\\\\SERVER\\share\\a", hostId: "local" }, [r.normalize("//server/share/")]), true);
});

test("default scope filters native list inputs, including pinned keys, before pagination/navigation", () => {
  const rows = [{ key: "one", cwd: "C:/src/one", hostId: "local" }, { key: "two", cwd: "C:/src/two", hostId: "local" },
    { key: "pinned", cwd: "C:/src/one/sub", hostId: "local" }, { key: "remote", cwd: "C:/src/one", hostId: "ssh:dev" }];
  const r = runtime({ rows });
  const original = () => {}, loadMore = {}, rowOptions = { canPin: true };
  const rendered = r.List({ original, listProps: { threadKeys: ["two", "pinned", "one", "unknown", "remote"], catalogPageScope: loadMore, rowOptions } });
  assert.equal(rendered.type, original);
  assert.deepEqual(rendered.props.threadKeys, ["pinned", "one"]);
  assert.equal(rendered.props.catalogPageScope, loadMore);
  assert.equal(rendered.props.rowOptions, rowOptions);
  assert.equal(r.Controls().props.value, "directory");
});

test("All shows every key with safe folder labels, full-path tooltips and original secondary content", () => {
  const r = runtime({ rows: [{ key: "one", cwd: "C:/src/<one>", hostId: "local" }, { key: "remote", cwd: "/work/two", hostId: "ssh:dev" }] });
  r.Controls().props.onChange({ target: { value: "all" } });
  const keys = ["one", "remote", "unknown"];
  const list = r.List({ original() {}, listProps: { threadKeys: keys, getRowSecondaryContent: () => "existing status" } });
  assert.equal(list.props.threadKeys, keys);
  const label = list.props.getRowSecondaryContent("one");
  assert.equal(label.props.children[0].props.children, "existing status");
  assert.equal(label.props.children[1].props.children, "<one>");
  assert.equal(label.props.children[1].props.title, "C:/src/<one>");
  assert.equal(list.props.getRowSecondaryContent("remote").props.children[1].props.children, "ssh:dev: two");
  assert.equal(list.props.getRowSecondaryContent("unknown").props.children[1].props.children, "所属不明");
});

test("scope survives runtime recreation, is isolated per workspace, and handles blocked storage", () => {
  const storage = new Map(), first = runtime({ storage });
  first.Controls().props.onChange({ target: { value: "all" } });
  assert.equal(runtime({ storage }).Controls().props.value, "all");
  assert.equal(runtime({ storage, roots: ["C:/src/two"] }).Controls().props.value, "directory");
  assert.equal(first.keyFor(["/a", "/b"]), first.keyFor(["/b", "/a", "/a"]));
  const blocked = runtime({ blockedStorage: true });
  blocked.Controls().props.onChange({ target: { value: "all" } });
  assert.equal(blocked.Controls().props.value, "all");
  storage.clear(); first.events.get("storage")({ key: null });
  assert.equal(first.Controls().props.value, "directory");
});

test("multi-root workspaces match any open folder; an empty workspace shows All", () => {
  const rows = [{ key: "a", cwd: "/a/sub", hostId: "local" }, { key: "b", cwd: "/b", hostId: "local" }, { key: "c", cwd: "/c", hostId: "local" }];
  const listProps = { threadKeys: ["a", "b", "c"] };
  assert.deepEqual(runtime({ roots: ["/a", "/b"], rows }).List({ original() {}, listProps }).props.threadKeys, ["a", "b"]);
  const empty = runtime({ roots: [], rows });
  assert.equal(empty.Controls().props.disabled, true);
  assert.equal(empty.Controls().props.value, "all");
  assert.deepEqual(empty.List({ original() {}, listProps }).props.threadKeys, ["a", "b", "c"]);
});

test("reviewed native functions transform into valid JavaScript; upstream edits stop detection", async () => {
  const source = await sourcePromise;
  const transformed = transformDirectoryFilter(source);
  acorn.parse(transformed, { ecmaVersion: "latest", sourceType: "module" });
  assert.ok(transformed.includes("function __cucDirectoryOriginalList(e)"));
  assert.ok(transformed.includes("function __cucDirectoryOriginalActions(e)"));
  assert.throws(() => transformDirectoryFilter(transformed), /Unrecognized/);
  assert.throws(() => transformDirectoryFilter(source.replace("items:n", "items:[]")), /Unsupported/);
  assert.throws(() => transformDirectoryFilter(source.replace("function CXi(e)", "function changed(e)")), /Unsupported/);
  assert.throws(() => transformDirectoryFilter(source.replace("Dy=U", "Changed=U")), /Unsupported/);
});

async function setup(t) {
  const f = await fixture(t);
  const assets = path.join(f.root, "codex", "webview", "assets");
  await fs.mkdir(assets, { recursive: true });
  const source = await headerPromise, file = path.join(assets, "header-reviewed.js");
  const legacySource = await sourcePromise;
  const main = path.join(assets, "app-initial-4f253310bfcc.js");
  const mainSource = legacySource + '\nvar Dy;export{Dy as _yn};const header="./header-reviewed.js";\n// nH as LCt,OE as ben,rH as ICt,AE as gen,kg as FTn,ly as nbn,Fmt as obn,a_ as Pwn';
  await fs.writeFile(main, mainSource);
  await fs.writeFile(file, source);
  await fs.writeFile(path.join(assets, "index.js"), 'const deps=["./app-initial-4f253310bfcc.js"];');
  await fs.writeFile(path.join(assets, "main.css"), "body {}\n");
  await fs.writeFile(path.join(assets, "..", "index.html"), '<script type="module" src="./assets/index.js"></script><link rel="stylesheet" href="./assets/main.css">');
  const manager = new DirectoryFilterManager({ getExtension: () => f.extension, storageRoot: path.join(f.root, "directory-backups") });
  return { ...f, assets, source, sidebar: file, main, mainSource, manager };
}

test("module installation is idempotent, restores exact originals, and keeps unknown edits", async t => {
  const f = await setup(t);
  assert.equal((await f.manager.inspect(true)).state, "unapplied");
  assert.equal((await f.manager.reconcile(true)).changed, true);
  const patched = await fs.readFile(f.sidebar, "utf8");
  assert.equal((await f.manager.reconcile(true)).changed, false);
  assert.equal(await fs.readFile(f.sidebar, "utf8"), patched);
  assert.equal((await f.manager.reconcile(false)).changed, true);
  assert.equal(await fs.readFile(f.sidebar, "utf8"), f.source);
  await f.manager.reconcile(true);
  await fs.appendFile(f.sidebar, "// unknown edit\n");
  await assert.rejects(f.manager.reconcile(false), /refusing to overwrite/);
  assert.equal(await fs.readFile(f.sidebar, "utf8"), patched + "// unknown edit\n");
});

test("corrupt backups and unrecognized patches cannot be overwritten", async t => {
  const f = await setup(t);
  await f.manager.reconcile(true);
  const target = await f.manager.target();
  await fs.writeFile(target.recordFile, JSON.stringify({ file: f.sidebar, source: f.source, hash: "invalid" }));
  await assert.rejects(f.manager.reconcile(false), /Invalid.*backup/);
  await fs.unlink(target.recordFile);
  await assert.rejects(f.manager.reconcile(true), /Unrecognized/);
});

test("unsupported catalog reports the installed version and update guidance without changing assets", async t => {
  const f = await setup(t);
  const catalog = f.mainSource.replace("Dy as _yn", "Dy as Changed");
  await fs.writeFile(f.main, catalog);
  for (const version of ["26.1007.21434", "26.1120.50957"]) {
    f.extension.packageJSON.version = version;
    const inspected = await f.manager.inspect(true, false, false);
    assert.equal(inspected.state, "unsupported");
    assert.equal(inspected.changed, false);
    assert.ok(inspected.reason.includes(`Codex ${version}`));
    assert.ok(inspected.reason.includes("internal structure"));
    assert.ok(inspected.reason.includes("Check for updates to Codex Customizer and Codex, then run Apply again."));
    assert.ok(inspected.reason.includes(version === "26.1007.21434"
      ? "selects esm-mixed-history-v1, but its structure does not match"
      : "Details: Unsupported IDE workspace catalog export."));
    assert.deepEqual(await f.manager.reconcile(true, false, false), inspected);
  }
  const disabled = await f.manager.reconcile(false);
  assert.equal(disabled.state, "unapplied");
  assert.match(disabled.reason, /not installed/);
  assert.equal(await fs.readFile(f.main, "utf8"), catalog);
  assert.equal(await fs.readFile(f.sidebar, "utf8"), f.source);
  await assert.rejects(fs.stat(path.join(f.root, "directory-backups")), /ENOENT/);
});

test("unsupported and ambiguous modules are read-only with clear status", async t => {
  const f = await setup(t);
  await fs.writeFile(f.sidebar, f.source.replace("View all ({total})", "Upstream changed"));
  const changed = await fs.readFile(f.sidebar, "utf8");
  assert.equal((await f.manager.reconcile(true)).state, "unsupported");
  assert.equal(await fs.readFile(f.sidebar, "utf8"), changed);
  await assert.rejects(fs.stat(path.join(f.root, "directory-backups")), /ENOENT/);
  await fs.writeFile(f.sidebar, f.source);
  await fs.writeFile(path.join(f.assets, "header-other.js"), f.source);
  await fs.appendFile(f.main, 'const another="./header-other.js";');
  assert.equal((await f.manager.reconcile(true)).state, "unsupported");
  await fs.writeFile(path.join(f.assets, "..", "index.html"), '<script type="module" src="../escape.js"></script>');
  assert.equal((await f.manager.reconcile(true)).state, "unsupported");
});

test("Apply, disabled setting, Remove, status and suspension manage the directory filter with plain paste", async t => {
  const f = await setup(t);
  const root = f.extension.extensionPath;
  const h = await loadExtension(root, false, { settings: { "directoryFilter.enabled": true, "plainTextPaste.enabled": true } });
  t.after(h.dispose);
  const applied = await h.commands.get("codexUiCustomizer.apply")();
  assert.equal(applied.directoryFilter.state, "reload-pending");
  assert.equal(applied.plainTextPaste.state, "reload-pending");
  const css = await fs.readFile(path.join(f.assets, "main.css"), "utf8");
  assert.ok(css.includes("[data-cuc-pin-row]:hover"));
  assert.ok(css.includes(":has(:focus-visible)"));
  assert.equal((await h.commands.get("codexUiCustomizer.showTarget")()).directoryFilter.state, "applied");
  assert.ok(h.lines.some(line => line.startsWith("Directory filter: applied")));
  h.setSetting("directoryFilter.enabled", false);
  h.setSetting("pins.enabled", false);
  await h.commands.get("codexUiCustomizer.apply")();
  assert.equal(await fs.readFile(f.sidebar, "utf8"), f.source);
  h.setSetting("directoryFilter.enabled", true);
  await h.commands.get("codexUiCustomizer.apply")();
  await h.commands.get("codexUiCustomizer.remove")();
  await h.customizations.autoCheck();
  assert.equal(await fs.readFile(f.sidebar, "utf8"), f.source);
  assert.equal(await fs.readFile(path.join(f.assets, "index.js"), "utf8"), 'const deps=["./app-initial-4f253310bfcc.js"];');
  assert.deepEqual(h.settingWrites, []);
});

test("IDE adapter wraps the actual preview, history merge, header and row binding", async () => {
  const source = await headerPromise;
  const patched = transformHeader(source);
  for (const name of ["Pt", "Zt", "pt"]) assert.ok(patched.includes(`function __cucDirectoryOriginal${name}(`));
  assert.ok(patched.includes("SF as __cucDirectoryNativeRow"));
  assert.ok(patched.includes("function De({__cucDirectorySummary:row,...props})"));
  assert.throws(() => transformHeader(source.replace("View all ({total})", "Upstream changed")), /Unsupported/);
  assert.throws(() => transformHeader(patched), /Unrecognized/);
});

test("Apply migrates an exact 0.5.0 sidebar patch to the IDE header; Remove restores both", async t => {
  const f = await setup(t);
  const legacy = await f.manager.legacyTarget();
  await fs.mkdir(legacy.directory, { recursive: true });
  const hash = require("node:crypto").createHash("sha256").update(f.mainSource).digest("hex");
  await fs.writeFile(legacy.recordFile, JSON.stringify({ file: f.main, hash, source: f.mainSource }));
  await fs.writeFile(f.main, transformDirectoryFilter(f.mainSource));
  assert.equal((await f.manager.inspect(true)).state, "outdated");
  assert.equal((await f.manager.reconcile(true)).changed, true);
  assert.equal(await fs.readFile(f.main, "utf8"), f.mainSource);
  assert.ok((await fs.readFile(f.sidebar, "utf8")).includes("directory-filter:ide-header:v17"));
  assert.equal((await f.manager.inspect(true)).state, "applied");
  await f.manager.reconcile(false);
  assert.equal(await fs.readFile(f.sidebar, "utf8"), f.source);
  assert.equal(await fs.readFile(f.main, "utf8"), f.mainSource);
});

test("unrecognized legacy edits stop migration before the IDE header changes", async t => {
  const f = await setup(t), legacy = await f.manager.legacyTarget();
  await fs.mkdir(legacy.directory, { recursive: true });
  const hash = require("node:crypto").createHash("sha256").update(f.mainSource).digest("hex");
  await fs.writeFile(legacy.recordFile, JSON.stringify({ file: f.main, hash, source: f.mainSource }));
  await fs.writeFile(f.main, transformDirectoryFilter(f.mainSource) + "// unrelated edit");
  await assert.rejects(f.manager.reconcile(true), /refusing to overwrite/);
  assert.equal(await fs.readFile(f.sidebar, "utf8"), f.source);
});

test("0.5.1 headers upgrade to pins/toggle without losing the original and can restore exactly", async t => {
  const f = await setup(t), target = await f.manager.target();
  const old = await fs.readFile(path.join(__dirname, "fixtures", "codex-ide-header-v2.txt"), "utf8");
  const hash = value => require("node:crypto").createHash("sha256").update(value).digest("hex");
  await fs.mkdir(target.directory, { recursive: true });
  await fs.writeFile(target.recordFile, JSON.stringify({ file: target.file, source: f.source, hash: hash(f.source), patchedHash: hash(old), revision: 2 }));
  await fs.writeFile(f.sidebar, old);
  assert.equal((await f.manager.inspect(true)).state, "outdated");
  await f.manager.reconcile(true);
  assert.ok((await fs.readFile(f.sidebar, "utf8")).includes("directory-filter:ide-header:v17"));
  const record = JSON.parse(await fs.readFile(target.recordFile, "utf8"));
  assert.equal(record.revision, "25-header-true-true-false");
  assert.equal(record.source, f.source);
  assert.equal((await f.manager.reconcile(true)).changed, false);
  // Model interruption after the backup update but before asset replacement.
  await fs.writeFile(f.sidebar, old);
  assert.equal((await f.manager.inspect(true)).state, "outdated");
  await f.manager.reconcile(true);
  await f.manager.reconcile(false);
  assert.equal(await fs.readFile(f.sidebar, "utf8"), f.source);
});

test("0.6.0 pin headers upgrade to selected/hover styling and preserve exact restoration", async t => {
  const f = await setup(t), target = await f.manager.target();
  const old = await fs.readFile(path.join(__dirname, "fixtures", "codex-ide-header-v3.txt"), "utf8");
  const hash = value => require("node:crypto").createHash("sha256").update(value).digest("hex");
  await fs.mkdir(target.directory, { recursive: true });
  await fs.writeFile(target.recordFile, JSON.stringify({ file: target.file, source: f.source, hash: hash(f.source), patchedHash: hash(old), revision: 3 }));
  await fs.writeFile(f.sidebar, old);
  assert.equal((await f.manager.inspect(true)).state, "outdated");
  await f.manager.reconcile(true);
  assert.ok((await fs.readFile(f.sidebar, "utf8")).includes("directory-filter:ide-header:v17"));
  assert.equal((await f.manager.reconcile(true)).changed, false);
  await f.manager.reconcile(false);
  assert.equal(await fs.readFile(f.sidebar, "utf8"), f.source);
});

test("0.6.1 headers upgrade to CSS pin visibility and contextual history controls", async t => {
  const f = await setup(t), target = await f.manager.target();
  const old = await fs.readFile(path.join(__dirname, "fixtures", "codex-ide-header-v4.txt"), "utf8");
  const hash = value => require("node:crypto").createHash("sha256").update(value).digest("hex");
  await fs.mkdir(target.directory, { recursive: true });
  await fs.writeFile(target.recordFile, JSON.stringify({ file: target.file, source: f.source, hash: hash(f.source), patchedHash: hash(old), revision: 4 }));
  await fs.writeFile(f.sidebar, old);
  assert.equal((await f.manager.inspect(true)).state, "outdated");
  await f.manager.reconcile(true);
  const updated = await fs.readFile(f.sidebar, "utf8");
  assert.ok(updated.includes("directory-filter:ide-header:v17"));
  assert.ok(updated.includes("function zt(props)"));
  assert.ok(!updated.includes("setHovered"));
  await f.manager.reconcile(false);
  assert.equal(await fs.readFile(f.sidebar, "utf8"), f.source);
});

test("0.6.2 headers upgrade from volatile native pins to verified persistent IDE state", async t => {
  const f = await setup(t), target = await f.manager.target();
  const old = await fs.readFile(path.join(__dirname, "fixtures", "codex-ide-header-v5.txt"), "utf8");
  const hash = value => require("node:crypto").createHash("sha256").update(value).digest("hex");
  await fs.mkdir(target.directory, { recursive: true });
  await fs.writeFile(target.recordFile, JSON.stringify({ file: target.file, source: f.source, hash: hash(f.source), patchedHash: hash(old), revision: 5 }));
  await fs.writeFile(f.sidebar, old);
  assert.equal((await f.manager.inspect(true)).state, "outdated");
  await f.manager.reconcile(true);
  const updated = await fs.readFile(f.sidebar, "utf8");
  assert.ok(updated.includes("directory-filter:ide-header:v17"));
  assert.ok(updated.includes("codex-ui-customizer.pins.v1"));
  assert.equal((await f.manager.reconcile(true)).changed, false);
  await f.manager.reconcile(false);
  assert.equal(await fs.readFile(f.sidebar, "utf8"), f.source);
});

test("0.6.3 headers upgrade to dark scope/header pins and restore exactly", async t => {
  const f = await setup(t), target = await f.manager.target();
  const old = await fs.readFile(path.join(__dirname, "fixtures", "codex-ide-header-v6.txt"), "utf8");
  const hash = value => require("node:crypto").createHash("sha256").update(value).digest("hex");
  await fs.mkdir(target.directory, { recursive: true });
  await fs.writeFile(target.recordFile, JSON.stringify({ file: target.file, source: f.source, hash: hash(f.source), patchedHash: hash(old), revision: 6 }));
  await fs.writeFile(f.sidebar, old);
  assert.equal((await f.manager.inspect(true)).state, "outdated");
  await f.manager.reconcile(true);
  const updated = await fs.readFile(f.sidebar, "utf8");
  assert.ok(updated.includes("directory-filter:ide-header:v17"));
  assert.ok(updated.includes("__cucDirectoryCurrentSavedPin"));
  assert.equal((await f.manager.reconcile(true)).changed, false);
  await f.manager.reconcile(false);
  assert.equal(await fs.readFile(f.sidebar, "utf8"), f.source);
});

test("directory filtering defaults to enabled and workspace configuration is restricted", () => {
  const manifest = require("../package.json");
  assert.equal(manifest.contributes.configuration.properties["codexUiCustomizer.directoryFilter.enabled"].default, true);
  assert.ok(manifest.capabilities.untrustedWorkspaces.restrictedConfigurations.includes("codexUiCustomizer.directoryFilter.enabled"));
});

test("Apply installs the directory filter when the setting has never been configured", async t => {
  const f = await setup(t);
  const h = await loadExtension(f.extension.extensionPath, false, { settings: { "directoryFilter.enabled": undefined } });
  t.after(h.dispose);
  const result = await h.commands.get("codexUiCustomizer.apply")();
  assert.equal(result.directoryFilter.state, "reload-pending");
  assert.ok((await fs.readFile(f.sidebar, "utf8")).includes("directory-filter:ide-header:v17"));
});

test("0.6.4/0.6.5 headers upgrade to refetch-safe persistent header controls", async t => {
  const f = await setup(t), target = await f.manager.target();
  const old = await fs.readFile(path.join(__dirname, "fixtures", "codex-ide-header-v7.txt"), "utf8");
  const hash = value => require("node:crypto").createHash("sha256").update(value).digest("hex");
  await fs.mkdir(target.directory, { recursive: true });
  await fs.writeFile(target.recordFile, JSON.stringify({ file: target.file, source: f.source, hash: hash(f.source), patchedHash: hash(old), revision: 7 }));
  await fs.writeFile(f.sidebar, old);
  assert.equal((await f.manager.inspect(true)).state, "outdated");
  await f.manager.reconcile(true);
  const updated = await fs.readFile(f.sidebar, "utf8");
  assert.ok(updated.includes("directory-filter:ide-header:v17"));
  assert.ok(updated.includes("confirmedRow"));
  assert.equal((await f.manager.reconcile(true)).changed, false);
  await f.manager.reconcile(false);
  assert.equal(await fs.readFile(f.sidebar, "utf8"), f.source);
});
