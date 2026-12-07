"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const acorn = require("acorn");
const vm = require("node:vm");
const { createStartupChat } = require("../src/features/history/runtime/startup-chat");
const { transformHeader } = require("../src/features/history/adapters/directory-filter-header");
const { DirectoryFilterManager } = require("../src/features/history/directory-filter");
const { fixture } = require("./helpers/file-links");
const { loadExtension } = require("./helpers/extension-host");

const row = (conversationId, cwd, recencyAt, extra = {}) => ({ kind: "local", conversation: { conversationId, cwd, recencyAt, hostId: "local", ...extra } });
const projects = { workspace: { rootPaths: ["/work/project"] } };
const router = "function WJ(){let{isDataRoute:e}=QJ.useContext(EY);return e?LYt():_Yt()}\nexport{WJ as DR};";

function runtime({ initialRoute, draft = "", visible = true } = {}) {
  const listeners = new Map(), timers = new Map(), navigated = [];
  let nextTimer = 0;
  const listen = (type, handler) => listeners.set(type, handler);
  const unlisten = (type, handler) => { if (listeners.get(type) === handler) listeners.delete(type); };
  const document = {
    visibilityState: visible ? "visible" : "hidden", draft,
    querySelector: selector => selector.startsWith("meta") ? initialRoute ? { content: initialRoute } : null : { textContent: document.draft },
    addEventListener: listen, removeEventListener: unlisten,
  };
  const window = { addEventListener: listen, removeEventListener: unlisten,
    setTimeout: (fn, delay) => { const id = ++nextTimer; timers.set(id, { fn, delay }); return id; },
    clearTimeout: id => timers.delete(id),
  };
  const feature = createStartupChat(document, window);
  const context = { projects, items: [row("latest", "/work/project", 10)], location: { pathname: "/", search: "" },
    query: { isSuccess: true, isFetching: false }, navigate: (...args) => navigated.push(args) };
  const flush = delay => {
    for (const [id, timer] of [...timers]) if (timer.delay === delay && timers.delete(id)) timer.fn();
  };
  return { ...feature, document, context, navigated, listeners, timers, flush };
}

test("startup chooses cwd activity independently of input order, pins, other hosts and pending rows", () => {
  const r = runtime();
  const items = [row("pinned-old", "/work/project", 2), row("other-folder", "/work/project-other", 100),
    row("remote", "/work/project", 1000, { hostId: "ssh:other" }), row("unknown-host", "/work/project", 1000, { hostId: undefined }),
    { kind: "local", pendingThreadStart: { task: { cwd: "/work/project", createdAt: 2000 } } },
    row("created", "/work/project", NaN, { createdAt: 12 }), row("updated", "/work/project", null, { updatedAt: 15 }),
    row("active", "/work/project/child", 20, { updatedAt: 1, createdAt: 1 })];
  assert.equal(r.latest(items, projects).conversationId, "active");
  assert.equal(r.latest([row("win", "c:\\SRC\\Proj\\child", 1)], { w: { rootPaths: ["C:/src/proj/"] } }).conversationId, "win");
  assert.equal(r.latest([row("case", "/Work/project", 1)], projects), null);
  assert.equal(r.latest([row("root", "/anywhere", 1)], { w: { rootPaths: ["/"] } }).conversationId, "root");
  assert.equal(r.latest(items, {}), null);
  r.stop();
});

test("startup waits for completed metadata and roots, then navigates once with replacement", () => {
  const r = runtime();
  r.update({ ...r.context, query: { isSuccess: false } }); r.flush(250);
  r.update({ ...r.context, query: { isSuccess: true, isFetching: true } }); r.flush(250);
  r.update({ ...r.context, projects: {} }); r.flush(250);
  assert.equal(r.navigated.length, 0);
  r.update(r.context); r.flush(250);
  assert.deepEqual(r.navigated, [["/local/latest", { replace: true }]]);
  r.update({ ...r.context, items: [row("newer", "/work/project", 100)] }); r.flush(250);
  assert.equal(r.navigated.length, 1);
  assert.equal(r.listeners.size, 0);
  assert.equal(r.timers.size, 0);
});

test("restored routes, initial panel routes, user input and drafts cancel startup permanently", () => {
  for (const event of ["pointerdown", "keydown", "beforeinput", "input", "paste", "drop", "compositionstart"]) {
    const r = runtime(); r.update(r.context);
    r.listeners.get(event)({ isTrusted: true }); r.flush(250);
    r.update(r.context); r.flush(250);
    assert.equal(r.navigated.length, 0, event);
    assert.equal(r.listeners.size, 0);
  }
  for (const options of [{ initialRoute: "/local/restored" }, { initialRoute: "/extension/panel/new" }, { draft: "unsent input" }]) {
    const r = runtime(options); r.update(r.context); r.flush(250);
    assert.equal(r.navigated.length, 0);
    assert.equal(r.timers.size, 0);
  }
  for (const location of [{ pathname: "/local/restored" }, { pathname: "/", search: "?prompt=hello" }, { pathname: "/settings" }]) {
    const r = runtime(); r.update(r.context);
    r.update({ ...r.context, location }); r.flush(250);
    r.update(r.context); r.flush(250);
    assert.equal(r.navigated.length, 0);
  }
});

test("empty cwd history, query failure and deadline do not open later arrivals", () => {
  for (const action of [r => { r.update({ ...r.context, items: [row("elsewhere", "/elsewhere", 100)] }); r.flush(250); },
    r => r.update({ ...r.context, query: { isError: true } }), r => r.flush(30000)]) {
    const r = runtime(); action(r);
    r.update(r.context); r.flush(250);
    assert.equal(r.navigated.length, 0);
    assert.equal(r.listeners.size, 0);
  }
});

test("hidden views wait for visibility; refreshed data and native restoration take precedence", () => {
  const r = runtime({ visible: false }); r.update(r.context); r.flush(250);
  assert.equal(r.navigated.length, 0);
  r.document.visibilityState = "visible"; r.listeners.get("visibilitychange")();
  r.update({ ...r.context, items: [row("newest", "/work/project", 30)] }); r.flush(250);
  assert.equal(r.navigated[0][0], "/local/newest");
  const waiting = runtime(); waiting.update(waiting.context);
  waiting.update({ ...waiting.context, query: { isSuccess: true, isFetching: true } }); waiting.flush(250);
  assert.equal(waiting.navigated.length, 0);
  waiting.update({ ...waiting.context, location: { pathname: "/local/native-restored" } }); waiting.flush(250);
  assert.equal(waiting.navigated.length, 0);
});

async function setup(t, latest = false) {
  const f = await fixture(t);
  const refreshed = latest === "26.1123.92249";
  f.extension.packageJSON.version = refreshed ? "26.1123.92249" : latest ? "26.1123.91003" : "26.1120.50957";
  const assets = path.join(f.extension.extensionPath, "webview", "assets");
  await fs.mkdir(assets, { recursive: true });
  const layout = latest === "26.1123.92249" ? latest : latest ? "26.1123" : "26.1120";
  const source = await fs.readFile(path.join(__dirname, `fixtures/codex-ide-header-${layout}.txt`), "utf8");
  const catalog = await fs.readFile(path.join(__dirname, `fixtures/codex-ide-catalog-${layout}.txt`), "utf8");
  const catalogName = refreshed ? "app-initial-81738e801dc1.js" : latest ? "app-initial-76cafbf16fdf.js" : "app-initial-31f2b6f9e90d.js";
  const routerName = refreshed ? "app-initial-ce1e5cc3c1c4.js" : latest ? "app-initial-f3ea6b8585db.js" : "app-initial-2d8c15675835.js";
  const routerSource = latest ? await fs.readFile(path.join(__dirname, `fixtures/codex-ide-router-${layout}.txt`), "utf8") : router;
  const header = path.join(assets, "header-reviewed.js");
  await fs.writeFile(header, source);
  await fs.writeFile(path.join(assets, catalogName), catalog);
  await fs.writeFile(path.join(assets, routerName), routerSource);
  await fs.writeFile(path.join(assets, "index.js"), `const deps=["./${catalogName}"];`);
  await fs.writeFile(path.join(assets, "main.css"), "body {}\n");
  await fs.writeFile(path.join(assets, "../index.html"), '<script type="module" src="./assets/index.js"></script><link rel="stylesheet" href="./assets/main.css">');
  const manager = new DirectoryFilterManager({ getExtension: () => f.extension, storageRoot: path.join(f.root, "directory-backups") });
  return { ...f, source, assets, header, manager, catalog, catalogName, routerName, routerSource };
}

for (const latest of [false, true, "26.1123.92249"]) {
const layout = latest === "26.1123.92249" ? latest : latest ? "26.1123" : "26.1120";
test(`${layout} header adapter supplies native unpinned rows, cwd and completed query state in both modes`, async t => {
  const f = await setup(t, latest);
  for (const directoryFilter of [false, true]) {
    const patched = transformHeader(f.source, { directoryFilter, startupChat: true });
    const ast = acorn.parse(patched, { ecmaVersion: "latest", sourceType: "module" });
    const wrapper = ast.body.find(node => node.id?.name === "Zt");
    const originalRows = [row("native", "/work/project", 10)];
    const supplied = [];
    const scope = { p: () => ({ pathname: "/", search: "" }), __cucStartupNavigate: () => () => {},
      k: () => projects, __cucStartupProjects: {}, te: () => ({ data: originalRows, isSuccess: true, isFetching: false }),
      Mt: value => value, __cucDirectoryOriginalPt: value => value,
      r: () => ({ useEffect: fn => fn() }), __cucStartupChat: { update: value => supplied.push(value) },
      d: () => ({ jsx: (component, props) => ({ component, props }) }), __cucStartupOriginalHeader: () => {} };
    if (latest === "26.1123.92249") Object.assign(scope, { et: scope.p, Le: scope.k, ce: scope.te, We: scope.r, q: () => ({ c() {} }), J: scope.d });
    else if (latest) Object.assign(scope, { $e: scope.p, ze: scope.k, ue: scope.te, Xe: scope.r, W: scope.d });
    const component = vm.runInNewContext(`(${patched.slice(wrapper.start, wrapper.end)})`, scope);
    component({});
    assert.equal(supplied[0].items, originalRows);
    assert.equal(supplied[0].projects, projects);
    assert.equal(supplied[0].query.isSuccess, true);
    assert.equal(patched.includes("function __cucDirectoryGet("), directoryFilter);
  }
});

test(`${layout} shared header upgrades, toggles independently, is idempotent, and restores exact original`, async t => {
  const f = await setup(t, latest);
  for (const [directory, startup] of [[true, false], [true, true], [false, true], [true, false]]) {
    assert.equal((await f.manager.reconcile(directory, startup)).state, "reload-pending");
    assert.equal((await f.manager.inspect(directory, startup)).state, "applied");
    assert.equal((await f.manager.reconcile(directory, startup)).changed, false);
    const patched = await fs.readFile(f.header, "utf8");
    assert.equal(patched.includes("startup-chat:v1"), startup);
    assert.equal(patched.includes("function __cucDirectoryGet("), directory);
  }
  await f.manager.reconcile(false, true);
  assert.equal((await f.manager.reconcile(false, false)).state, "reload-pending");
  assert.equal(await fs.readFile(f.header, "utf8"), f.source);
});

test(`${layout} changed router behavior is rejected before writing header or backups`, async t => {
  const f = await setup(t, latest);
  await fs.writeFile(path.join(f.assets, f.routerName), f.routerSource.replace("return e?", "return !e?"));
  const result = await f.manager.reconcile(false, true);
  assert.equal(result.state, "unsupported");
  assert.ok(result.reason.includes("startup-chat navigation hook"));
  assert.equal(await fs.readFile(f.header, "utf8"), f.source);
  await assert.rejects(fs.access(path.join(f.root, "directory-backups")), { code: "ENOENT" });
});

test(`${layout} startup setting defaults off; Apply/Remove and disabled directory filtering manage it`, async t => {
  const manifest = require("../package.json");
  assert.equal(manifest.contributes.configuration.properties["codexUiCustomizer.startupChat.enabled"].default, false);
  assert.ok(manifest.capabilities.untrustedWorkspaces.restrictedConfigurations.includes("codexUiCustomizer.startupChat.enabled"));
  const f = await setup(t, latest);
  const h = await loadExtension(f.extension.extensionPath, false, { version: f.extension.packageJSON.version, settings: { "startupChat.enabled": true, "directoryFilter.enabled": false } });
  t.after(h.dispose);
  const applied = await h.commands.get("codexUiCustomizer.apply")();
  assert.equal(applied.directoryFilter.state, "unapplied");
  assert.equal(applied.startupChat.state, "reload-pending");
  assert.ok((await fs.readFile(f.header, "utf8")).includes("startup-chat:v1"));
  assert.ok(h.lines.some(line => line.includes("Settings startupChat.enabled: true")));
  await h.commands.get("codexUiCustomizer.remove")();
  assert.equal(await fs.readFile(f.header, "utf8"), f.source);
  await h.customizations.autoCheck();
  assert.equal(await fs.readFile(f.header, "utf8"), f.source);
  await h.commands.get("codexUiCustomizer.apply")();
  h.setSetting("startupChat.enabled", false);
  await h.commands.get("codexUiCustomizer.apply")();
  assert.equal(await fs.readFile(f.header, "utf8"), f.source);
  assert.deepEqual(h.settingWrites, []);
});
}

test("26.1123 invalid catalog exports and edited native headers are protected", async t => {
  const f = await setup(t, true);
  for (const fragment of ["rb as YDn", "oD as eln", "Vbt as NOn"]) {
    await fs.writeFile(path.join(f.assets, f.catalogName), f.catalog.replace(fragment, "Missing as Changed"));
    const result = await f.manager.reconcile(true, true);
    assert.equal(result.features.directoryFilter.state, "unsupported");
    assert.equal(result.features.startupChat.state, "unsupported");
    assert.equal(await fs.readFile(f.header, "utf8"), f.source);
  }
  await fs.writeFile(path.join(f.assets, f.catalogName), f.catalog);
  assert.throws(() => transformHeader(f.source.replace("View all ({total})", "Changed upstream"), { startupChat: true }), /Unsupported/);
  await f.manager.reconcile(true, true);
  await fs.appendFile(f.header, "\n// another edit");
  const edited = await fs.readFile(f.header, "utf8");
  await assert.rejects(f.manager.reconcile(false, false), /refusing to overwrite/);
  assert.equal(await fs.readFile(f.header, "utf8"), edited);
});

test("directory filtering and startup remain available when the pin setter export is unavailable", async t => {
  const f = await setup(t, "26.1123.92249");
  await fs.writeFile(path.join(f.assets, f.catalogName), f.catalog.replace("W$ as jJ,", ""));
  const result = await f.manager.reconcile(true, true);
  assert.equal(result.features.directoryFilter.state, "reload-pending");
  assert.equal(result.features.pins.state, "unsupported");
  assert.equal(result.features.startupChat.state, "reload-pending");
  assert.equal((await f.manager.reconcile(false, true)).state, "reload-pending");
  assert.equal((await f.manager.reconcile(false, true)).changed, false);
  await f.manager.reconcile(false, false);
  assert.equal(await fs.readFile(f.header, "utf8"), f.source);
});

test("pins remain available when the workspace export is unavailable", async t => {
  const f = await setup(t, "26.1123.92249");
  const withoutProjects = f.catalog.replace("db as tOn,", "");
  assert.notEqual(withoutProjects, f.catalog);
  await fs.writeFile(path.join(f.assets, f.catalogName), withoutProjects);
  const result = await f.manager.reconcile(true, true);
  assert.equal(result.features.directoryFilter.state, "unsupported");
  assert.equal(result.features.startupChat.state, "unsupported");
  assert.equal(result.features.pins.state, "reload-pending");
  const patched = await fs.readFile(f.header, "utf8");
  assert.doesNotMatch(patched, /as __cucDirectoryProjects/);
  assert.match(patched, /directoryFilter:false/);
  assert.match(patched, /as __cucDirectorySetPin/);
  assert.equal((await f.manager.reconcile(true, true)).changed, false);
  await f.manager.reconcile(false, false);
  assert.equal(await fs.readFile(f.header, "utf8"), f.source);
});

test("every history feature can be toggled independently through Apply and Remove", async t => {
  const f = await setup(t, "26.1123.92249");
  const host = await loadExtension(f.extension.extensionPath, false, {
    version: f.extension.packageJSON.version,
    settings: { "directoryFilter.enabled": true, "pins.enabled": true, "startupChat.enabled": true },
  });
  t.after(host.dispose);
  for (const [directory, pins, startup] of [
    [true, false, false], [false, true, false], [false, false, true],
    [true, true, false], [true, false, true], [false, true, true], [true, true, true],
  ]) {
    host.setSetting("directoryFilter.enabled", directory);
    host.setSetting("pins.enabled", pins);
    host.setSetting("startupChat.enabled", startup);
    const result = await host.commands.get("codexUiCustomizer.apply")();
    for (const [name, enabled] of [["directoryFilter", directory], ["pins", pins], ["startupChat", startup]])
      assert.equal(result[name].state, enabled ? "reload-pending" : "unapplied", name);
    const patched = await fs.readFile(f.header, "utf8");
    assert.equal(patched.includes("as __cucDirectorySetPin"), pins);
    assert.equal(patched.includes("startup-chat:v1"), startup);
    assert.equal((await host.commands.get("codexUiCustomizer.apply")()).changed, false);
  }
  await host.commands.get("codexUiCustomizer.remove")();
  assert.equal(await fs.readFile(f.header, "utf8"), f.source);
  assert.deepEqual(host.settingWrites, []);
});

test("Apply reports startup independently, preserves directory controls, retries after repair, and removes both", async t => {
  const f = await setup(t, "26.1123.92249");
  const routerFile = path.join(f.assets, f.routerName);
  await fs.writeFile(routerFile, f.routerSource.replace("fromRouteId", "unsupportedRouteId"));
  const settings = { "startupChat.enabled": true, "directoryFilter.enabled": true };
  const host = await loadExtension(f.extension.extensionPath, false, { version: f.extension.packageJSON.version, settings });
  t.after(host.dispose);
  const result = await host.commands.get("codexUiCustomizer.apply")();
  assert.equal(result.directoryFilter.state, "reload-pending");
  assert.equal(result.startupChat.state, "unsupported");
  assert.equal(result.changed, true);
  const directoryOnly = await fs.readFile(f.header, "utf8");
  assert.match(directoryOnly, /function __cucDirectoryGet/);
  assert.doesNotMatch(directoryOnly, /startup-chat:v1/);
  assert.ok(host.lines.some(line => line.startsWith("Directory filter: reload-pending")));
  assert.ok(host.lines.some(line => line.startsWith("Startup chat: unsupported")));
  const repeat = await host.commands.get("codexUiCustomizer.apply")();
  assert.equal(repeat.directoryFilter.state, "applied");
  assert.equal(repeat.startupChat.state, "unsupported");
  assert.equal(repeat.changed, false);
  await fs.writeFile(routerFile, f.routerSource);
  const repaired = await host.commands.get("codexUiCustomizer.apply")();
  assert.equal(repaired.directoryFilter.state, "reload-pending");
  assert.equal(repaired.startupChat.state, "reload-pending");
  assert.match(await fs.readFile(f.header, "utf8"), /startup-chat:v1/);
  await host.commands.get("codexUiCustomizer.remove")();
  assert.equal(await fs.readFile(f.header, "utf8"), f.source);
  assert.deepEqual(host.settingWrites, []);
});

test("26.1123.92249 rejects invalid catalog exports and protects upstream edits", async t => {
  const f = await setup(t, "26.1123.92249");
  for (const fragment of ["db as tOn", "gD as iln", "_D as rln", "vD as eln", "Nbt as zOn", "Ebt as UOn", "V_ as mPn"]) {
    await fs.writeFile(path.join(f.assets, f.catalogName), f.catalog.replace(fragment, "Missing as Changed"));
    const result = await f.manager.reconcile(true, true);
    assert.equal(result.features.directoryFilter.state, "unsupported", fragment);
    assert.equal(result.features.startupChat.state, "unsupported");
    assert.equal(await fs.readFile(f.header, "utf8"), f.source);
    await assert.rejects(fs.access(path.join(f.root, "directory-backups")), { code: "ENOENT" });
  }
  await fs.writeFile(path.join(f.assets, f.catalogName), f.catalog);
  assert.throws(() => transformHeader(f.source.replace("View all ({total})", "Changed upstream"), { startupChat: true }), /Unsupported/);
  await f.manager.reconcile(true, true);
  await fs.appendFile(f.header, "\n// another edit");
  const edited = await fs.readFile(f.header, "utf8");
  await assert.rejects(f.manager.reconcile(false, false), /refusing to overwrite/);
  assert.equal(await fs.readFile(f.header, "utf8"), edited);
});

test("the faulty revision-15 React binding upgrades from its verified backup and restores exactly", async t => {
  const f = await setup(t, "26.1123.92249");
  const current = transformHeader(f.source, { startupChat: true });
  const marker = current.indexOf("/* codex-ui-customizer:directory-filter:ide-header:v17 */");
  assert.ok(marker > 0);
  const faulty = current.slice(0, marker) + current.slice(marker).replaceAll("We()", "q()").replace("ide-header:v17", "ide-header:v15");
  assert.ok(faulty.includes("q().useEffect"));
  const target = await f.manager.target();
  const hash = value => require("node:crypto").createHash("sha256").update(value).digest("hex");
  await fs.mkdir(target.directory, { recursive: true });
  await fs.writeFile(target.recordFile, JSON.stringify({ file: target.file, source: f.source, hash: hash(f.source), patchedHash: hash(faulty), revision: "15-startup-v1-true" }));
  await fs.writeFile(f.header, faulty);
  assert.equal((await f.manager.inspect(true, true)).state, "outdated");
  assert.equal((await f.manager.reconcile(true, true)).state, "reload-pending");
  const fixed = await fs.readFile(f.header, "utf8");
  assert.ok(fixed.includes("We().useEffect"));
  assert.ok(fixed.includes("We().useMemo"));
  assert.equal(fixed.includes("q().useEffect"), false);
  assert.equal((await f.manager.reconcile(true, true)).changed, false);
  await f.manager.reconcile(false, false);
  assert.equal(await fs.readFile(f.header, "utf8"), f.source);
});
