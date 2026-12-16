"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const { fixture } = require("./helpers/file-links");
const { DirectoryFilterManager } = require("../src/features/history/directory-filter");
const reviewed = require("./fixtures/codex-mixed-26.1021.json");

async function setup(t) {
  const f = await fixture(t);
  f.extension.packageJSON.version = "26.1021.22027";
  const assets = path.join(f.extension.extensionPath, "webview/assets");
  const storageRoot = path.join(f.root, "directory-backups");
  const manager = new DirectoryFilterManager({ getExtension: () => f.extension, storageRoot });
  await fs.mkdir(assets, { recursive: true });
  const fileNames = Object.fromEntries(Object.entries(reviewed).map(([key, value]) => [key, value.file.replace(/-[a-f0-9]{12}\.js$/, "-renamed.js")]));
  const sources = {};
  for (const [key, value] of Object.entries(reviewed)) {
    let source = value.source;
    for (const [role, renamed] of Object.entries(fileNames)) source = source.replaceAll(reviewed[role].file, renamed);
    if (key === "header") source += '\nconst historyLabel = "header.recentTasks.seeAll";';
    sources[key] = source;
    await fs.writeFile(path.join(assets, fileNames[key]), source);
  }
  await fs.writeFile(path.join(assets, "index.js"), 'import("./app-main-test.js");');
  await fs.writeFile(path.join(assets, "app-main-test.js"), 'import "./app-runtime-test.js";');
  await fs.writeFile(path.join(assets, "app-runtime-test.js"), `import "./${fileNames.header}"; import "./${fileNames.catalog}";`);
  await fs.writeFile(path.join(assets, "header-unreferenced.js"), sources.header);
  await fs.writeFile(path.join(assets, "../index.html"), '<script type="module" src="./assets/index.js"></script>');
  return { manager, storageRoot, sources, files: Object.fromEntries(Object.entries(fileNames).map(([key, file]) => [key, path.join(assets, file)])) };
}

test("split history follows the referenced header, wraps every native list and restores both modes", async t => {
  const { manager, sources, files } = await setup(t);
  await assert.rejects(manager.legacyTarget(), /expected one known module/);
  assert.equal((await manager.reconcile(true, true)).state, "reload-pending");
  const combined = await fs.readFile(files.header, "utf8");
  assert.match(combined, /import\{c as __cucHistoryProjects\}from "\.\/thread-context-inputs-renamed\.js"/);
  assert.match(combined, /import\{O as __cucStartupNavigate\}from "\.\/chunk-KS7C4IRE-renamed\.js"/);
  assert.equal([...combined.matchAll(/__cucHistoryGet\(\)\.Row/g)].length, 3);
  assert.equal((await manager.reconcile(true, true)).changed, false);
  assert.equal((await manager.reconcile(false, true)).state, "reload-pending");
  assert.doesNotMatch(await fs.readFile(files.header, "utf8"), /history-popup:v1/);
  assert.equal((await manager.reconcile(false, false)).state, "reload-pending");
  assert.equal(await fs.readFile(files.header, "utf8"), sources.header);
});

test("split history applies popup controls when startup navigation is unavailable", async t => {
  const { manager, sources, files } = await setup(t);
  const router = sources.router.replace("e?$t():Mt()", "e?Mt():$t()");
  assert.notEqual(router, sources.router);
  await fs.writeFile(files.router, router);
  const result = await manager.reconcile(true, true);
  assert.equal(result.features.directoryFilter.state, "reload-pending");
  assert.equal(result.features.startupChat.state, "unsupported");
  assert.equal((await manager.reconcile(true, false)).state, "applied");
  assert.doesNotMatch(await fs.readFile(files.header, "utf8"), /startup-chat:v1/);
  assert.equal((await manager.reconcile(false, false)).state, "reload-pending");
  assert.equal(await fs.readFile(files.header, "utf8"), sources.header);
});
