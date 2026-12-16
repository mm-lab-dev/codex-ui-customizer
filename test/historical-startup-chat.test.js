"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const vm = require("node:vm");
const acorn = require("acorn");
const { fixture } = require("./helpers/file-links");
const { DirectoryFilterManager } = require("../src/features/history/directory-filter");

const parse = source => acorn.parse(source, { ecmaVersion: "latest", sourceType: "module" });
const read = role => fs.readFile(path.join(__dirname, `fixtures/codex-startup-26.1117-${role}.txt`), "utf8");

async function setup(t) {
  const f = await fixture(t);
  f.extension.packageJSON.version = "26.1117.31558";
  const assets = path.join(f.extension.extensionPath, "webview/assets");
  await fs.mkdir(assets, { recursive: true });
  const files = { header: "header-cda5e5b26231.js", catalog: "app-initial-83cfc9b74f22.js", router: "app-initial-30fc13281a3b.js", query: "app-initial-f5f5c378e90e.js" };
  const sources = {};
  for (const [role, file] of Object.entries(files)) {
    sources[role] = await read(role);
    files[role] = path.join(assets, file);
    await fs.writeFile(files[role], sources[role]);
  }
  await fs.writeFile(path.join(assets, "index.js"), 'const deps=["./app-initial-83cfc9b74f22.js"];');
  await fs.writeFile(path.join(assets, "../index.html"), '<script type="module" src="./assets/index.js"></script>');
  const storageRoot = path.join(f.root, "directory-backups");
  const manager = new DirectoryFilterManager({ getExtension: () => f.extension, storageRoot });
  return { files, sources, manager, storageRoot };
}

test("26.1117 startup-only applies without pin exports and remains restorable", async t => {
  const { files, sources, manager } = await setup(t);
  assert.equal((await manager.reconcile(false, true)).state, "reload-pending");
  const patched = await fs.readFile(files.header, "utf8");
  assert.match(patched, /import\{QL as __cucStartupNavigate\}/);
  assert.match(patched, /import\{oTn as __cucStartupProjects\}/);
  assert.doesNotMatch(patched, /__cucDirectory/);
  const ast = parse(patched), component = ast.body.find(node => node.id?.name === "Zt");
  const aliases = ast.body.find(node => node.declarations?.some(item => item.id.name === "__cucStartupNative"));
  const router = parse(sources.router);
  const reactPieces = router.body.filter(node => node.declarations?.some(item => ["p", "m", "iDe", "Vf"].includes(item.id.name)));
  const factories = vm.runInNewContext(`const a=(factory,loaded)=>()=>{if(!loaded){loaded={exports:{}};factory(loaded.exports,loaded)}return loaded.exports};\n${reactPieces.map(node => sources.router.slice(node.start, node.end)).join("\n")}\n({O:m,r:Vf})`);
  const native = factories.O(), internals = native.__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE;
  const items = [{ conversation: { conversationId: "latest" } }], seen = [];
  internals.H = { useEffect: fn => fn() };
  const context = { ...factories, p: () => ({ pathname: "/" }), i: () => ({ repo: { rootPaths: ["/repo"] } }),
    te: () => ({ data: items, isSuccess: true }), Mt: value => value, __cucStartupProjects: {},
    __cucStartupNavigate: () => () => {}, __cucStartupOriginalHeader: () => null, __cucStartupChat: { update: ctx => seen.push(ctx) } };
  vm.runInNewContext(`${patched.slice(aliases.start, aliases.end)}\n(${patched.slice(component.start, component.end)})({})`, context);
  assert.equal(seen[0].items, items);
  assert.equal(seen[0].query.isSuccess, true);
  assert.equal((await manager.inspect(false, true)).state, "applied");
  assert.equal((await manager.reconcile(false, true)).changed, false);
  await fs.writeFile(files.router, sources.router.replace("?_Xt():ZYt()", "?ZYt():_Xt()"));
  assert.equal((await manager.inspect(false, true)).state, "unsupported");
  assert.equal((await manager.reconcile(false, false)).state, "reload-pending");
  assert.equal(await fs.readFile(files.header, "utf8"), sources.header);
});

test("26.1117 history popup applies without the pin API and switches startup mode independently", async t => {
  const { files, sources, manager } = await setup(t);
  assert.equal((await manager.reconcile(true, false)).state, "reload-pending");
  const history = await fs.readFile(files.header, "utf8");
  assert.match(history, /directory-filter:history-popup:v1/);
  assert.match(history, /import\{oTn as __cucHistoryProjects\}/);
  assert.doesNotMatch(history, /startup-chat:v1|__cucDirectoryInitPins/);
  assert.equal((await manager.reconcile(true, false)).changed, false);
  assert.equal((await manager.reconcile(true, true)).state, "reload-pending");
  assert.match(await fs.readFile(files.header, "utf8"), /startup-chat:v1/);
  assert.equal((await manager.reconcile(true, true)).changed, false);
  assert.equal((await manager.reconcile(false, true)).state, "reload-pending");
  assert.doesNotMatch(await fs.readFile(files.header, "utf8"), /history-popup:v1/);
  assert.equal((await manager.reconcile(false, false)).state, "reload-pending");
  assert.equal(await fs.readFile(files.header, "utf8"), sources.header);
});

test("26.1117 history popup rejects an unreviewed list boundary", async t => {
  const { files, sources, manager, storageRoot } = await setup(t);
  const edited = sources.header.replace("children:y.map(e=>", "children:y.slice(0,1).map(e=>");
  assert.notEqual(edited, sources.header);
  await fs.writeFile(files.header, edited);
  assert.equal((await manager.reconcile(true, false)).state, "unsupported");
  assert.equal(await fs.readFile(files.header, "utf8"), edited);
  await assert.rejects(fs.access(storageRoot), { code: "ENOENT" });
});

test("26.1117 startup-only rejects unreviewed conversation query and router before writing", async t => {
  const { files, sources, manager, storageRoot } = await setup(t);
  for (const [role, from, to] of [["query", "qGo as ba", "HGo as ba"], ["router", "?_Xt():ZYt()", "?ZYt():_Xt()"], ["catalog", "gd.LOCAL_PROJECTS", "gd.OTHER_PROJECTS"]]) {
    await fs.writeFile(files[role], sources[role].replace(from, to));
    assert.equal((await manager.reconcile(false, true)).state, "unsupported", role);
    assert.equal(await fs.readFile(files.header, "utf8"), sources.header);
    await assert.rejects(fs.access(storageRoot), { code: "ENOENT" });
    await fs.writeFile(files[role], sources[role]);
  }
});
