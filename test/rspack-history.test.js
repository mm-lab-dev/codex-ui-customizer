"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const vm = require("node:vm");
const { transformRspackHistory, verifyRspackHistoryModules } = require("../src/features/history/adapters/rspack-history");
const { parse, factories } = require("../src/webview/rspack-modules");
const { createStartupChat } = require("../src/features/history/runtime/startup-chat");
const { loadExtension } = require("./helpers/extension-host");
const { DirectoryFilterManager } = require("../src/features/history/directory-filter");
const { rebuildRspack } = require("./helpers/rebuild-rspack");

const versions = ["26.1201.41126", "26.1204.51411", "26.1212.32238", "26.1215.22330", "26.1218.51550"];
const fixtures = versions.map(version => require(`./fixtures/codex-rspack-${version}.json`));
const chunk = modules => `export const __rspack_esm_ids=[]; export const __webpack_modules__={${modules.join(",")}};`;

async function setup(t, fixture) {
  const root = await fs.mkdtemp(path.join(__dirname, ".tmp-rspack-history-"));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const assets = path.join(root, "webview/assets");
  await fs.mkdir(path.join(assets, "async"), { recursive: true });
  await fs.writeFile(path.join(root, "webview/index.html"), '<script type="module" src="./assets/vendor.js"></script><script type="module" src="./assets/boot.js"></script>');
  await fs.writeFile(path.join(assets, "vendor.js"), chunk([]));
  const names = ["history", "history2", "query", "workspace", "router", "routes"];
  if (fixture.modules.fo2r) names.push("scope");
  const table = Object.fromEntries(names.map((_, i) => [i + 1, "reviewed"]));
  await fs.writeFile(path.join(assets, "boot.js"), `import * as peer from "./vendor.js";
    const runtime=()=>{}; runtime.miniCssF=id=>id+".css"; var modules={launch(e,t,r){${names.map((_, i) => `r.e(${i + 1});`).join("")}}}; runtime.m=modules;
    runtime.u=id=>\`assets/async/\${id}.\${(${JSON.stringify(table)})[id]}.js\`;
    runtime.O(void 0,[1],()=>runtime("launch"));
    export {runtime as __webpack_require__, peer as __rspack_esm_ids};`);
  const modules = fixture.modules;
  const contents = [chunk([modules.WjL2 ?? modules.njNY ?? modules.gnsf]), chunk([modules.WjL2 ?? modules.njNY ?? modules.gnsf]), chunk([modules.u0fC, ...[modules.Q840 ?? modules.xIlt].filter(Boolean)]),
    chunk([modules.ndjw]), chunk([modules.Ywss ?? modules.eBxJ ?? modules.tUnq]), chunk([modules.ad0f])];
  if (modules.fo2r) contents.push(chunk([modules.fo2r]));
  const files = names.map((_, i) => path.join(assets, `async/${i + 1}.reviewed.js`));
  await Promise.all(files.map((file, i) => fs.writeFile(file, contents[i])));
  return { root, files, contents, target: { query: files[2], workspace: files[3], router: files[4], routes: files[5], scope: files[6], moduleFiles: files } };
}

for (const fixture of fixtures) {
  test(`Rspack ${fixture.version}: highlight setting toggles without disabling startup navigation`, async t => {
    const f = await setup(t, fixture);
    const host = await loadExtension(f.root, false, { version: fixture.version,
      settings: { "startupChat.enabled": true } });
    t.after(host.dispose);
    for (const controls of [false, true]) {
      host.setSetting("directoryFilter.enabled", controls);
      host.setSetting("pins.enabled", controls);
      for (const highlight of [true, false, true]) {
        host.setSetting("startupChat.highlightEnabled", highlight);
        const applied = await host.commands.get("codexUiCustomizer.apply")();
        assert.equal(applied.startupChat.state, "reload-pending");
        for (const file of f.files.slice(0, 2)) {
          const source = await fs.readFile(file, "utf8");
          assert.equal(source.includes("latest:(conversations,projects)"), highlight);
          assert.ok(source.includes("__cucRspackStartup.update("));
          parse(source);
        }
        assert.equal((await host.commands.get("codexUiCustomizer.apply")()).changed, false);
        const status = await host.commands.get("codexUiCustomizer.showTarget")();
        assert.equal(status.startupChat.state, "applied");
        assert.ok(host.lines.includes(`Settings startupChat.highlightEnabled: ${highlight}`));
      }
    }
    await host.commands.get("codexUiCustomizer.remove")();
    for (let i = 0; i < f.files.length; i++) assert.equal(await fs.readFile(f.files[i], "utf8"), f.contents[i]);
  });

  test(`Rspack ${fixture.version}: independent feature combinations, repeat Apply and Remove`, async t => {
    const f = await setup(t, fixture);
    const host = await loadExtension(f.root, false, { version: fixture.version, settings: { "plainTextPaste.enabled": false } });
    t.after(host.dispose);
    for (const [directory, pins, startup] of [
      [true, true, true], [true, false, false], [false, true, false], [false, false, true],
      [true, true, false], [true, false, true], [false, true, true],
    ]) {
      host.setSetting("directoryFilter.enabled", directory);
      host.setSetting("pins.enabled", pins);
      host.setSetting("startupChat.enabled", startup);
      const applied = await host.commands.get("codexUiCustomizer.apply")();
      assert.ok(applied, host.errors.join("\n"));
      for (const [name, enabled] of [["directoryFilter", directory], ["pins", pins], ["startupChat", startup]]) {
        assert.equal(applied[name].state, enabled ? "reload-pending" : "unapplied", `${name}: ${applied[name].reason}`);
      }
      const patched = await Promise.all(f.files.slice(0, 2).map(file => fs.readFile(file, "utf8")));
      for (const source of patched) {
        parse(source);
        assert.equal(source.includes("history-popup:v1"), directory || pins);
        assert.equal(source.includes("startup-chat:v1"), startup);
      }
      assert.equal((await host.commands.get("codexUiCustomizer.apply")()).changed, false);
    }
    await host.commands.get("codexUiCustomizer.remove")();
    for (let i = 0; i < f.files.length; i++) assert.equal(await fs.readFile(f.files[i], "utf8"), f.contents[i]);
  });
}

for (const fixture of fixtures) test(`${fixture.version}: renamed graph applies, upgrades, reports its generation and restores`, async t => {
  const rebuilt = rebuildRspack(fixture, { reorderImports: true });
  const f = await setup(t, rebuilt);
  const host = await loadExtension(f.root, false, { version: fixture === fixtures.at(-1) ? "27.1.1" : fixture.version, settings: {
    "directoryFilter.enabled": true, "pins.enabled": true, "startupChat.enabled": true,
  } });
  t.after(host.dispose);
  const applied = await host.commands.get("codexUiCustomizer.apply")();
  assert.ok(applied, host.errors.join("\n"));
  assert.equal(applied.directoryFilter.state, "reload-pending", applied.directoryFilter.reason);
  assert.equal(applied.startupChat.state, "reload-pending", applied.startupChat.reason);
  assert.equal(applied.directoryFilter.adapter, "generation-5");
  const restarted = new DirectoryFilterManager({
    getExtension: () => ({ extensionPath: f.root, packageJSON: { version: fixture.version } }),
    storageRoot: path.join(f.root, "directory-backups"),
  });
  assert.equal((await restarted.inspect(true, true, true)).state, "applied");
  assert.equal((await host.commands.get("codexUiCustomizer.apply")()).changed, false);
  const status = await host.commands.get("codexUiCustomizer.showTarget")();
  assert.match(status.directoryFilter.reason, /adapter=generation-5/);
  await host.commands.get("codexUiCustomizer.remove")();
  for (let i = 0; i < f.files.length; i++) assert.equal(await fs.readFile(f.files[i], "utf8"), f.contents[i]);
});

test("startup highlight setting keeps the existing default and is machine scoped", () => {
  const manifest = require("../package.json");
  const key = "codexUiCustomizer.startupChat.highlightEnabled";
  const setting = manifest.contributes.configuration.properties[key];
  assert.equal(setting.type, "boolean");
  assert.equal(setting.default, true);
  assert.equal(setting.scope, "machine");
  assert.ok(manifest.capabilities.untrustedWorkspaces.restrictedConfigurations.includes(key));
});

test("Rspack refuses unreviewed structures and dependencies from a different profile", async t => {
  const f = await setup(t, fixtures[1]);
  await verifyRspackHistoryModules(f.target);
  for (const [index, modified, role] of [
    [2, f.contents[2].replace('isLoading:w', 'changedLoading:w'), "query"],
    [2, chunk([fixtures[1].modules.u0fC, fixtures[0].modules.Q840]), "scope"],
    [3, chunk([fixtures[0].modules.ndjw]), "workspace dependency"],
  ]) {
    assert.notEqual(modified, f.contents[index]);
    await fs.writeFile(f.files[index], modified);
    await assert.rejects(verifyRspackHistoryModules(f.target), new RegExp(`${role} module structure`));
    await fs.writeFile(f.files[index], f.contents[index]);
  }
  const source = chunk([fixtures[1].modules.WjL2]);
  assert.throws(() => transformRspackHistory(source.replace('"xIlt"', '"unknown"'), { history: true, startup: true }), /history module structure/);
});

test("Apply upgrades a verified previous Rspack revision and Remove restores the original", async t => {
  const f = await setup(t, fixtures[1]);
  const host = await loadExtension(f.root, false, { version: fixtures[1].version,
    settings: { "directoryFilter.enabled": true, "pins.enabled": true, "startupChat.enabled": true } });
  t.after(host.dispose);
  await host.commands.get("codexUiCustomizer.apply")();
  const { createHash } = require("node:crypto");
  const hash = text => createHash("sha256").update(text).digest("hex");
  for (const file of f.files.slice(0, 2)) {
    const recordFile = path.join(f.root, "directory-backups", hash(file), "original.json");
    const record = JSON.parse(await fs.readFile(recordFile, "utf8"));
    const previous = await fs.readFile(file, "utf8") + "\n/* verified previous revision */";
    await fs.writeFile(file, previous);
    await fs.writeFile(recordFile, JSON.stringify({ ...record, revision: "25-rspack-history-true-true-true", patchedHash: hash(previous) }));
  }
  const upgraded = await host.commands.get("codexUiCustomizer.apply")();
  assert.equal(upgraded.startupChat.state, "reload-pending");
  for (const file of f.files.slice(0, 2)) assert.equal((await fs.readFile(file, "utf8")).includes("verified previous revision"), false);
  assert.equal((await host.commands.get("codexUiCustomizer.apply")()).changed, false);
  await host.commands.get("codexUiCustomizer.remove")();
  for (let i = 0; i < f.files.length; i++) assert.equal(await fs.readFile(f.files[i], "utf8"), f.contents[i]);
});

for (const fixture of fixtures.slice(1)) test(`${fixture.version} startup adapts the atom snapshot and waits for loaded, idle history`, () => {
  const id = fixture.modules.WjL2 ? "WjL2" : fixture.modules.njNY ? "njNY" : "gnsf";
  const source = transformRspackHistory(chunk([fixture.modules[id]]), { history: true, startup: true });
  const factory = factories(parse(source)).find(node => node.key.name === id).value;
  const header = factory.body.body.find(node => node.id?.name === "__cucRspackStartupHeader");
  assert.match(source.slice(header.start, header.end), /const items=__cucRspackNativeItems\(query.data\?\?\[\]\)/);
  const normalizer = factory.body.body.find(node => node.id?.name === "__cucRspackStartupQuery");
  const normalize = vm.runInNewContext(`(${source.slice(normalizer.start, normalizer.end)})`);
  const timers = new Map(), navigated = [];
  let next = 0;
  const document = { visibilityState: "visible", querySelector: () => null, addEventListener() {}, removeEventListener() {} };
  const window = { addEventListener() {}, removeEventListener() {},
    setTimeout: (fn, delay) => { timers.set(++next, { fn, delay }); return next; }, clearTimeout: id => timers.delete(id) };
  const runtime = createStartupChat(document, window);
  const rows = [
    { conversationId: "old", hostId: "local", cwd: "C:/repo", recencyAt: 1 },
    { conversationId: "latest", hostId: "local", cwd: "C:/repo/sub", recencyAt: 10 },
    { conversationId: "remote", hostId: "remote", cwd: "C:/repo", recencyAt: 100 },
  ];
  const update = snapshot => runtime.update({ query: normalize(snapshot),
    items: rows.map(conversation => ({ kind: "local", conversation })),
    projects: { work: { rootPaths: ["C:/repo"] } }, location: { pathname: "/", search: "" },
    navigate: (...args) => navigated.push(args) });
  const flush = () => { for (const [id, timer] of [...timers]) if (timer.delay === 250 && timers.delete(id)) timer.fn(); };
  for (const snapshot of [
    { isFetched: false, isLoading: true, isFetching: false },
    { data: rows, isFetched: true, isLoading: false, isFetching: true },
  ]) { update(snapshot); flush(); assert.equal(navigated.length, 0); }
  update({ data: rows, isFetched: true, isLoading: false, isFetching: false }); flush();
  assert.deepEqual(navigated, [["/local/latest", { replace: true }]]);
  update({ data: rows, isFetched: true, isLoading: false, isFetching: false }); flush();
  assert.equal(navigated.length, 1);
  assert.equal(timers.size, 0);
});

test("26.1212 verifies its separate scope and rejects mixed dependencies", async t => {
  const f = await setup(t, fixtures[2]);
  await verifyRspackHistoryModules(f.target, { startupChat: true });
  for (const [index, module, role] of [
    [2, fixtures[1].modules.u0fC, "query"],
    [3, fixtures[1].modules.ndjw, "workspace"],
    [4, fixtures[1].modules.Ywss, "router"],
    [5, fixtures[1].modules.ad0f, "routes"],
    [6, fixtures[1].modules.xIlt, "scope"],
  ]) {
    await fs.writeFile(f.files[index], chunk([module]));
    await assert.rejects(verifyRspackHistoryModules(f.target, { startupChat: true }), new RegExp(`${role} module structure`));
    await fs.writeFile(f.files[index], f.contents[index]);
  }
});

test("restoration uses verified backups even after native dependencies change generation", async t => {
  const f = await setup(t, fixtures[2]);
  const manager = new DirectoryFilterManager({ getExtension: () => ({ extensionPath: f.root, packageJSON: { version: fixtures[2].version } }), storageRoot: path.join(f.root, "restore-backups") });
  assert.equal((await manager.reconcile(true, true, true)).state, "reload-pending");
  await fs.writeFile(f.files[2], 'export const __webpack_modules__={newQuery(e,t){return ["recent-conversations-meta","refreshRecentConversations"]}};');
  const reopened = new DirectoryFilterManager({ getExtension: () => ({ extensionPath: f.root }), storageRoot: path.join(f.root, "restore-backups") });
  assert.equal((await reopened.reconcile(false, false, false)).state, "reload-pending");
  for (let i = 0; i < 2; i++) assert.equal(await fs.readFile(f.files[i], "utf8"), f.contents[i]);
  assert.match(await fs.readFile(f.files[2], "utf8"), /newQuery/);
});

test("an unsupported workspace does not prevent independently verified pins", async t => {
  const f = await setup(t, fixtures[2]);
  await fs.writeFile(f.files[3], f.contents[3].replace("rootPaths", "changedRootPaths"));
  const manager = new DirectoryFilterManager({ getExtension: () => ({ extensionPath: f.root, packageJSON: { version: fixtures[2].version } }), storageRoot: path.join(f.root, "fallback-backups") });
  const result = await manager.reconcile(true, false, true);
  assert.equal(result.features.directoryFilter.state, "unsupported");
  assert.equal(result.features.pins.state, "reload-pending");
  await manager.reconcile(false, false, false);
  for (let i = 0; i < 2; i++) assert.equal(await fs.readFile(f.files[i], "utf8"), f.contents[i]);
});

test("old named backups report a numbered adapter and remain restorable without version metadata", async t => {
  const f = await setup(t, fixtures[2]);
  const storageRoot = path.join(f.root, "numbered-backups");
  const manager = new DirectoryFilterManager({ getExtension: () => ({ extensionPath: f.root, packageJSON: { version: fixtures[2].version } }), storageRoot });
  assert.equal((await manager.reconcile(true)).state, "reload-pending");
  const target = await manager.target({ validateCatalog: false });
  for (const file of target.targets) {
    const record = JSON.parse(await fs.readFile(file.recordFile, "utf8"));
    assert.equal(record.generation, "generation-5");
    await fs.writeFile(file.recordFile, JSON.stringify({ ...record, generation: "rspack-history-v1" }));
  }
  assert.equal((await manager.inspectCombined(false, false, false)).adapter, "generation-5");
  const reopened = new DirectoryFilterManager({ getExtension: () => ({ extensionPath: f.root }), storageRoot });
  assert.equal((await reopened.reconcile(false, false, false)).state, "reload-pending");
  for (let i = 0; i < 2; i++) assert.equal(await fs.readFile(f.files[i], "utf8"), f.contents[i]);
});
