"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const vm = require("node:vm");
const { spawnSync } = require("node:child_process");
const acorn = require("acorn");
const { analyzeBindings } = require("../src/compatibility/binding-scopes");
const { discoverCatalog } = require("../src/features/history/adapters/directory-filter-structure");
const { transformHeader } = require("../src/features/history/adapters/directory-filter-header");
const { rebuildModule, rebuildReviewed } = require("./helpers/rebuild-module");
const { fixture } = require("./helpers/file-links");
const { DirectoryFilterManager } = require("../src/features/history/directory-filter");
const profiles = require("../src/features/history/adapters/structural-profiles.json");
const parse = source => acorn.parse(source, { ecmaVersion: "latest", sourceType: "module" });
const read = name => fs.readFile(path.join(__dirname, "fixtures", name), "utf8");

for (const profile of profiles) {
  test(`${profile.id} explicit and shorthand row imports both link to the original public export`, async () => {
    const original = await read(`codex-ide-header-${profile.id}.txt`);
    const catalog = discoverCatalog(await read(`codex-ide-catalog-${profile.id}.txt`));
    const ast = parse(original), declaration = ast.body.find(n => n.type === "ImportDeclaration" && n.specifiers.some(s => s.local.name === profile.bindings.De));
    const spec = declaration.specifiers.find(s => s.local.name === profile.bindings.De);
    const imported = spec.imported.name;
    const shorthand = rebuildModule(original, { onlyKnown: true, names: { [spec.local.name]: imported } }).source.replace(`${imported} as ${imported}`, imported);
    for (const source of [original, shorthand]) {
      const patched = transformHeader(source, { startupChat: true });
      const row = parse(patched).body.filter(n => n.type === "ImportDeclaration").flatMap(n => n.specifiers).find(s => s.local.name === "__cucDirectoryNativeRow");
      assert.equal(row.imported.name, imported);
      // Parse success cannot detect a nonexistent ESM export. Link the result
      // against modules exposing only the original public export contracts.
      const contracts = Object.fromEntries(parse(source).body.filter(n => n.type === "ImportDeclaration").map(n => [n.source.value, n.specifiers.map(s => s.imported.name)]));
      contracts[declaration.source.value].push(...Object.values(catalog.exports));
      const reactModule = profile.imports.find(item => item.local === profile.bindings.c).module;
      contracts[reactModule].push(profile.router);
      const script = `const vm=require('node:vm');const contracts=${JSON.stringify(contracts)};const modules=new Map(Object.entries(contracts).map(([file,names])=>[file,new vm.SourceTextModule([...new Set(names)].map((name,i)=>'const b'+i+'=()=>{};export{b'+i+' as '+name+'}').join(';'))]));new vm.SourceTextModule(${JSON.stringify(patched)}).link(name=>modules.get(name)).catch(error=>{console.error(error.message);process.exitCode=1});`;
      const result = spawnSync(process.execPath, ["--experimental-vm-modules", "--no-warnings", "-"], { input: script, encoding: "utf8", timeout: 15000 });
      assert.equal(result.status, 0, result.error?.message ?? result.stderr);
    }
  });

  test(`${profile.id} opaque host-call swaps and undefined update helpers are rejected`, async () => {
    const source = await read(`codex-ide-catalog-${profile.id}.txt`), ast = parse(source);
    const host = ast.body.find(n => n.id?.name === profile.catalogFunctions.host);
    const result = host.body.body[0].argument, left = result.left.callee, right = result.right.callee;
    const changed = source.slice(0, left.start) + right.name + source.slice(left.end, right.start) + left.name + source.slice(right.end);
    const context = { [left.name]: () => "host-A", [right.name]: () => "host-B" };
    assert.equal(vm.runInNewContext(`(${source.slice(host.start, host.end)})(null,'thread')`, context), "host-A");
    assert.equal(vm.runInNewContext(`(function host(e,t){return ${right.name}(e,t)??${left.name}(e,t)})(null,'thread')`, context), "host-B");
    assert.throws(() => discoverCatalog(changed), /Unsupported/);
    const update = ast.body.find(n => n.id?.name === profile.catalogFunctions.update), helper = update.params[3].right.callee;
    assert.throws(() => discoverCatalog(source.slice(0, helper.start) + "notDefinedAnywhere" + source.slice(helper.end)), /Unsupported/);
    // Renaming all occurrences of an untracked helper still lacks proof of
    // its definition; a consistent textual rename must not grant permission.
    assert.throws(() => discoverCatalog(rebuildModule(source, { onlyKnown: true, names: { [helper.name]: "opaqueNewHelper" } }).source), /Unsupported/);
    assert.ok(discoverCatalog(rebuildReviewed(source, profile.id, "catalog", { prefix: "proven_", exports: true }).source));
  });

  test(`${profile.id} project assignments resolve to the exported module binding`, async () => {
    const source = await read(`codex-ide-catalog-${profile.id}.txt`), ast = parse(source);
    const variable = ast.body.filter(n => n.type === "VariableDeclaration").flatMap(n => n.declarations).find(n => n.id.name === profile.catalog.projects);
    const name = variable.id.name, init = source.slice(variable.init.start, variable.init.end);
    const replace = text => source.slice(0, variable.start) + text + source.slice(variable.end);
    const lazy = replace(`${name};function initializeProject(){${name}=${init}}`);
    assert.equal(discoverCatalog(lazy).exports.projects, profile.catalogExports[name]);
    for (const declaration of [
      `${name};function shadow(${name}){${name}=${init}}`,
      `${name};function shadow(){let ${name};${name}=${init}}`,
      `${name};{let ${name};${name}=${init}}`,
      `${name};function shadow(){try{}catch(${name}){${name}=${init}}}`,
      `${name};class Shadow{static{var ${name};${name}=${init}}}`,
      `${name};for(let ${name} of []){${name}=${init}}`,
    ]) assert.throws(() => discoverCatalog(replace(declaration)), /Unsupported/);
    const registry = variable.init.arguments[0].name;
    assert.throws(() => discoverCatalog(replace(`${name};function captured(${registry}){${name}=${init}}`)), /Unsupported/);
    // A decoy must neither hide the valid module assignment nor make it
    // ambiguous merely because its parameter has the same minified spelling.
    assert.ok(discoverCatalog(lazy + `\nfunction decoy(${name}){${name}=${init}}`));
  });
}

test("module binding resolution keeps var hoisting, imports, parameters and catch bindings distinct", () => {
  const ast = parse("import {atom} from './module.js';var project;function lazy(project){project=atom}function assign(){project=atom;var other}try{}catch(project){project=atom}");
  const scopes = analyzeBindings(ast), assignments = [];
  function walk(node) { if (!node?.type) return; if (node.type === "AssignmentExpression") assignments.push(node); for (const value of Object.values(node)) if (Array.isArray(value)) value.forEach(walk); else if (value?.type) walk(value); }
  walk(ast);
  assert.notEqual(scopes.resolve(assignments[0].left).scope, scopes.moduleScope);
  assert.equal(scopes.resolve(assignments[1].left).scope, scopes.moduleScope);
  assert.notEqual(scopes.resolve(assignments[2].left).scope, scopes.moduleScope);
  for (const assignment of assignments) assert.equal(scopes.resolve(assignment.right).scope, scopes.moduleScope);
});

test("a verified revision-16 shorthand-import patch upgrades, is idempotent and restores exact bytes", async t => {
  const f = await fixture(t), assets = path.join(f.extension.extensionPath, "webview/assets");
  await fs.mkdir(assets, { recursive: true });
  const original = await read("codex-ide-header-26.1123.92249.txt");
  const source = rebuildModule(original, { names: { te: "pR" }, onlyKnown: true }).source.replace("pR as pR", "pR");
  const file = path.join(assets, "header-reviewed.js");
  await fs.writeFile(file, source);
  await fs.writeFile(path.join(assets, "app-initial-81738e801dc1.js"), await read("codex-ide-catalog-26.1123.92249.txt"));
  await fs.writeFile(path.join(assets, "index.js"), 'const deps=["./app-initial-81738e801dc1.js"];');
  await fs.writeFile(path.join(assets, "../index.html"), '<script type="module" src="./assets/index.js"></script>');
  const manager = new DirectoryFilterManager({ getExtension: () => f.extension, storageRoot: path.join(f.root, "header-backups") });
  const target = await manager.target();
  const bad = transformHeader(source).replace("pR as __cucDirectoryNativeRow", "__cucDirectoryNativeRow").replace("ide-header:v17", "ide-header:v16");
  const hash = value => require("node:crypto").createHash("sha256").update(value).digest("hex");
  await fs.mkdir(target.directory, { recursive: true });
  await fs.writeFile(target.recordFile, JSON.stringify({ file, source, hash: hash(source), patchedHash: hash(bad), revision: 16 }));
  await fs.writeFile(file, bad);
  assert.equal((await manager.inspect(true)).state, "outdated");
  assert.equal((await manager.reconcile(true)).state, "reload-pending");
  assert.ok((await fs.readFile(file, "utf8")).includes("pR as __cucDirectoryNativeRow"));
  assert.equal((await manager.reconcile(true)).changed, false);
  await manager.reconcile(false);
  assert.equal(await fs.readFile(file, "utf8"), source);
});
