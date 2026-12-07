"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const vm = require("node:vm");
const acorn = require("acorn");
const { fingerprint, matchProfile } = require("../src/compatibility/structural-match");
const { discoverCatalog, discoverHeader, discoverNavigation } = require("../src/features/history/adapters/directory-filter-structure");
const { transformHeader } = require("../src/features/history/adapters/directory-filter-header");
const { DirectoryFilterManager } = require("../src/features/history/directory-filter");
const { fixture } = require("./helpers/file-links");
const { rebuildModule, rebuildReviewed } = require("./helpers/rebuild-module");
const parse = source => acorn.parse(source, { ecmaVersion: "latest", sourceType: "module" });
const signature = source => fingerprint(parse(source).body[0]);
const read = name => fs.readFile(path.join(__dirname, "fixtures", name), "utf8");

test("structural fingerprints ignore binding spelling and formatting while retaining scope and semantics", () => {
  const source = "function original(input){let outer=input+1;return input.map(inner=>{let local=inner+outer;return {result:local,field:input.value}})}";
  const rebuilt = rebuildModule(source).source.replaceAll(";", ";\n  ");
  assert.equal(signature(source).hash, signature(rebuilt).hash);
  for (const changed of [source.replace("inner+outer", "inner+inner"), source.replace("input.value", "input.other"),
    source.replace("input+1", "input-1"), source.replace("result:", "other:"), source.replace("input+1", "input+2")])
    assert.notEqual(signature(source).hash, signature(changed).hash);
  assert.notEqual(signature("function a(){return JSON.parse(value)}").hash, signature("function a(){return other.parse(value)}").hash);
  assert.notEqual(signature("function a(){return null}").hash, signature("function a(){return 1e999}").hash);
  const shadowed = "function a(x){let y=x;{let x=2;y=x;}return y}";
  assert.equal(signature(shadowed).hash, signature(rebuildModule(shadowed).source).hash);
  assert.notEqual(signature(shadowed).hash, signature(shadowed.replace("y=x;}", "y=y;}" )).hash);
});

test("duplicate candidates and inconsistent shared bindings cannot match a reviewed graph", () => {
  const source = parse("function first(e){return e.value} function second(t){return t.value}");
  const nodes = source.body.map(node => ({ node, signature: fingerprint(node) }));
  assert.equal(matchProfile(nodes, { target: nodes[0].signature }, ["first"]), null);
  const reference = parse("function a(){return read(atom)} function b(){return write(atom)}");
  const changed = parse("function x(){return get(one)} function y(){return put(two)}");
  assert.equal(matchProfile(changed.body.map(node => ({ node, signature: fingerprint(node) })),
    Object.fromEntries(reference.body.map((node, i) => [i, fingerprint(node)]))), null);
});

for (const layout of ["26.1120", "26.1123", "26.1123.92249"]) {
  test(`${layout} rebuilt locals/functions and catalog exports resolve to the actual bindings`, async () => {
    const catalog = rebuildReviewed(await read(`codex-ide-catalog-${layout}.txt`), layout, "catalog", { prefix: "catalog_", exports: true });
    const descriptor = discoverCatalog(catalog.source);
    const original = await read(`codex-ide-header-${layout}.txt`);
    assert.throws(() => transformHeader(original.replace("recent-tasks-search", "changed-search")), /Unsupported/);
    const originalMain = parse(original).body.find(n => n.type === "ImportDeclaration" && n.specifiers.some(s => ["NR", "pR"].includes(s.imported?.name))).source.value;
    const rebuilt = rebuildReviewed(original, layout, "header", { prefix: "header_", dependencies: { [originalMain]: catalog.exports },
      names: layout === "26.1123.92249" ? { We: "scope", q: "compiler", et: "location", J: "props", Le: "query", K: "current" } : {} });
    // Whitespace/comments around declarations must not affect either matching
    // or finding the unfiltered native list for startup selection.
    for (const node of parse(rebuilt.source).body.filter(n => n.type === "FunctionDeclaration").reverse())
      rebuilt.source = rebuilt.source.slice(0, node.id.end) + " /* rebuilt */ " + rebuilt.source.slice(node.id.end);
    const adapter = discoverHeader(rebuilt.source, descriptor);
    const patched = transformHeader(rebuilt.source, { catalogAdapter: descriptor, startupChat: true, navigationExport: "actualNavigate" });
    const ast = parse(patched);
    assert.ok(patched.includes(`${descriptor.exports.projects} as __cucDirectoryProjects`));
    assert.ok(patched.includes(`${descriptor.exports.state} as __cucDirectoryStateQuery`));
    assert.ok(patched.includes(`${descriptor.exports.host} as __cucDirectoryPinHost`));
    assert.ok(patched.includes("actualNavigate as __cucStartupNavigate"));
    assert.ok(patched.includes(`function ${adapter.bindings.Pt}(items)`));
    assert.ok(patched.includes("get items(){return __cucDirectoryOriginalPt}"));
    // Execute the rebuilt startup wrapper with the discovered bindings.
    const supplied = [], rows = [{ conversationId: "native" }], projects = { one: { rootPaths: ["/repo"] } };
    const context = { __cucStartupNavigate: () => () => {}, __cucStartupProjects: {}, __cucDirectoryOriginalPt: value => value,
      __cucStartupChat: { update: value => supplied.push(value) }, __cucStartupOriginalHeader() {} };
    Object.assign(context, { [adapter.bindings.d]: () => ({ pathname: "/new", search: "" }), [adapter.bindings.g]: () => projects,
      [adapter.query]: () => ({ data: rows, isSuccess: true }), [adapter.bindings.c]: () => ({ useEffect: fn => fn() }),
      [adapter.bindings.y]: () => ({ jsx: (component, props) => ({ component, props }) }) });
    context.__cucStartupNative = { location: context[adapter.bindings.d], projects: context[adapter.bindings.g], query: context[adapter.query],
      react: context[adapter.bindings.c], jsx: context[adapter.bindings.y], items: value => value };
    const wrapper = ast.body.find(n => n.type === "FunctionDeclaration" && n.id.name === adapter.bindings.Zt);
    vm.runInNewContext(`(${patched.slice(wrapper.start, wrapper.end)})`, context)({});
    assert.equal(supplied[0].items, rows);
    assert.equal(supplied[0].projects, projects);
    // Retain class/id/literal/operator checks instead of masking UI changes.
    for (const changed of [rebuilt.source.replace("recent-tasks-search", "changed-search"), rebuilt.source.replace("View all ({total})", "Changed behavior")])
      assert.throws(() => discoverHeader(changed, descriptor), /Unsupported/);
    assert.throws(() => discoverCatalog(catalog.source.replace("data?.value", "data")), /Unsupported/);
  });
}

for (const [layout, hook, data, plain, alias] of [
  ["26.1120", "WJ", "LYt", "_Yt", "DR"],
  ["26.1123", "AJ", "vXt", "QYt", "cz"],
  ["26.1123.92249", "AJ", "CXt", "rXt", "cz"],
]) {
  test(`${layout} navigation follows the complete renamed graph and rejects branch swaps`, async () => {
    const source = await read(`codex-ide-router-${layout}.txt`);
    const rebuilt = rebuildReviewed(source, layout, "navigation", { prefix: "router_", exports: true });
    assert.equal(discoverNavigation(source), alias);
    assert.equal(discoverNavigation(rebuilt.source), rebuilt.exports[alias]);
    assert.throws(() => discoverNavigation(rebuilt.source.replace(
      `?${rebuilt.names[data]}():${rebuilt.names[plain]}()`,
      `?${rebuilt.names[plain]}():${rebuilt.names[data]}()`)), /Unsupported/);
    assert.throws(() => discoverNavigation(rebuilt.source.replace("fromRouteId", "differentRouteId")), /Unsupported/);
  });
}

async function rebuiltFixture(t) {
  const f = await fixture(t);
  const original = await read("codex-ide-header-26.1123.92249.txt");
  const catalog = rebuildReviewed(await read("codex-ide-catalog-26.1123.92249.txt"), "26.1123.92249", "catalog", { prefix: "catalog_", exports: true,
    paths: { "./header-reviewed.js": "./header-build456.js" } });
  const router = rebuildReviewed(await read("codex-ide-router-26.1123.92249.txt"), "26.1123.92249", "navigation", { prefix: "router_", exports: true });
  const header = rebuildReviewed(original, "26.1123.92249", "header", { prefix: "header_", dependencies: { "./app-initial-81738e801dc1.js": catalog.exports, "./app-initial-ce1e5cc3c1c4.js": router.exports },
    paths: { "./app-initial-81738e801dc1.js": "./app-initial-build123.js", "./app-initial-ce1e5cc3c1c4.js": "./app-initial-build789.js" } });
  const assets = path.join(f.extension.extensionPath, "webview/assets");
  await fs.mkdir(assets, { recursive: true });
  const headerFile = path.join(assets, "header-build456.js"), main = path.join(assets, "app-initial-build123.js");
  await fs.writeFile(main, catalog.source);
  await fs.writeFile(headerFile, header.source);
  await fs.writeFile(path.join(assets, "app-initial-build789.js"), router.source);
  await fs.writeFile(path.join(assets, "index.js"), 'const deps=["./app-initial-build123.js"];');
  await fs.writeFile(path.join(assets, "../index.html"), '<script type="module" src="./assets/index.js"></script>');
  const storageRoot = path.join(f.root, "structural-backups");
  const manager = new DirectoryFilterManager({ getExtension: () => f.extension, storageRoot });
  return { ...f, manager, headerFile, main, header, catalog, router, storageRoot };
}

test("rebuilt bundle applies all header modes, is idempotent, reopens backups and restores exact bytes", async t => {
  const f = await rebuiltFixture(t);
  for (const [directory, startup] of [[true, true], [false, true], [true, false], [true, true]]) {
    assert.equal((await f.manager.reconcile(directory, startup)).state, "reload-pending");
    assert.equal((await f.manager.inspect(directory, startup)).state, "applied");
    assert.equal((await f.manager.reconcile(directory, startup)).changed, false);
  }
  assert.equal((await f.manager.reconcile(false, false)).state, "reload-pending");
  assert.equal(await fs.readFile(f.headerFile, "utf8"), f.header.source);
  assert.equal(await fs.readFile(f.main, "utf8"), f.catalog.source);
});

test("invalid feature structures are rejected while independently verified startup support remains usable", async t => {
  for (const mutation of ["state", "export", "duplicate", "scope", "import"]) {
    const f = await rebuiltFixture(t);
    if (mutation === "state") await fs.writeFile(f.main, f.catalog.source.replace("data?.value", "data"));
    if (mutation === "export") await fs.writeFile(f.main, f.catalog.source.replace(`${f.catalog.names.Nbt} as`, "missingBinding as"));
    if (mutation === "scope") await fs.writeFile(f.headerFile, f.header.source.replace("localConversations:", "differentConversations:"));
    if (mutation === "import") await fs.writeFile(f.headerFile, f.header.source.replace("grt as", "wrongReactFactory as"));
    if (mutation === "duplicate") {
      const ast = parse(f.header.source), item = ast.body.find(n => n.id?.name === f.header.names.Mt);
      const duplicate = f.header.source.slice(item.start, item.end).replace(`function ${f.header.names.Mt}(`, "function duplicate(");
      await fs.appendFile(f.headerFile, "\n" + duplicate);
    }
    const before = await fs.readFile(f.headerFile, "utf8");
    const result = await f.manager.reconcile(true, true);
    if (mutation === "state") {
      assert.equal(result.features.directoryFilter.state, "reload-pending");
      assert.equal(result.features.pins.state, "unsupported");
      assert.equal(result.features.startupChat.state, "reload-pending", mutation + ": " + result.features.startupChat.reason);
      assert.match(await fs.readFile(f.headerFile, "utf8"), /startup-chat:v1/);
      await f.manager.reconcile(false, false);
      assert.equal(await fs.readFile(f.headerFile, "utf8"), before);
    } else {
      assert.equal(result.features.directoryFilter.state, "unsupported", mutation);
      assert.equal(result.features.startupChat.state, "unsupported");
      assert.equal(await fs.readFile(f.headerFile, "utf8"), before, mutation);
      await assert.rejects(fs.access(f.storageRoot), { code: "ENOENT" });
    }
  }
});

test("a changed native export at the same path refreshes a verified existing patch", async t => {
  const f = await rebuiltFixture(t);
  await f.manager.reconcile(true, true);
  await fs.writeFile(f.main, f.catalog.source.replace(f.catalog.exports.zOn, "newStateExport"));
  assert.equal((await f.manager.inspect(true, true)).state, "outdated");
  assert.equal((await f.manager.reconcile(true, true)).state, "reload-pending");
  assert.ok((await fs.readFile(f.headerFile, "utf8")).includes("newStateExport as __cucDirectoryStateQuery"));
  assert.equal((await f.manager.reconcile(true, true)).changed, false);
  await f.manager.reconcile(false, false);
  assert.equal(await fs.readFile(f.headerFile, "utf8"), f.header.source);
});
