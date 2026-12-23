"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const vm = require("node:vm");
const { selectHistoryAdapter, selectGeneration, compareVersions, validateRanges, ranges } = require("../src/features/history/adapters/generation-registry");
const { resolveGraph } = require("../src/features/history/adapters/rspack/resolve");
const { transformRspackHistory } = require("../src/features/history/adapters/rspack-history");
const { parse, factories, walkStartupChunks } = require("../src/webview/rspack-modules");
const { rebuildRspack } = require("./helpers/rebuild-rspack");

const chunk = text => `export const __webpack_modules__={${text}};`;
const versions = ["26.1201.41126", "26.1204.51411", "26.1212.32238", "26.1215.22330", "26.1218.51550"];
const fixtures = versions.map(version => require(`./fixtures/codex-rspack-${version}.json`));
const chunksFor = fixture => Object.entries(fixture.modules).map(([id, text]) => ({ file: id + ".js", source: chunk(text) }));

for (const fixture of fixtures) {
  test(`${fixture.version}: generation and graph survive renamed module IDs, exports and relocated producers`, () => {
    const rebuilt = rebuildRspack(fixture, { reorderImports: true });
    let chunks = chunksFor(rebuilt);
    // Move/reorder files and merge the scope producer with an unrelated peer.
    const scopeFixtureId = ["Q840", "xIlt", "fo2r"].find(id => rebuilt.modules[id]);
    chunks = chunks.filter(entry => ![`${scopeFixtureId}.js`, "ndjw.js"].includes(entry.file));
    chunks.push({ file: "merged.js", source: chunk([rebuilt.modules[scopeFixtureId], rebuilt.modules.ndjw].join(",")) });
    chunks.reverse();
    chunks.forEach((entry, i) => { entry.file = `moved/chunk-${i}.js`; });
    const resolution = resolveGraph(chunks, { startupChat: true });
    // The new build must resolve without adding a build-specific profile.
    assert.equal(resolution.profile.reviewedVersion, fixture.version === "26.1218.51550" ? "26.1215.22330" : fixture.version);
    assert.equal(resolution.modules.workspace.id, rebuilt.renamed.get("ndjw"));
    const original = chunk(rebuilt.modules.WjL2 ?? rebuilt.modules.njNY ?? rebuilt.modules.gnsf);
    const selected = selectHistoryAdapter({ target: { rspack: true }, source: original, options: {}, version: fixture.version });
    assert.equal(selected.adapter.id, "generation-5");
    const generated = transformRspackHistory(original, { history: true, startup: true, resolution });
    const factory = factories(parse(generated))[0].value;
    const at = node => generated.slice(node.start, node.end);
    const workspace = factory.body.body.find(node => node.type === "VariableDeclaration" && node.declarations[0].id.name === "__cucRspackWorkspace");
    const load = factory.params[2].name;
    const dependencies = new Map(factory.body.body.flatMap(node => node.declarations ?? [])
      .filter(node => node.init?.callee?.name === load).map(node => [node.init.arguments[0].value, node.id.name]));
    const scopeId = resolution.modules.scope.id, scope = dependencies.get(scopeId);
    const atom = resolution.modules.scope.exports[resolution.profile.exports.atom];
    const projects = resolution.modules.workspace.exports[resolution.profile.exports.projects];
    const signal = {}, value = { work: { rootPaths: ["/repo"] } };
    const context = {
      [scope]: { [atom]: actual => { assert.equal(actual, signal); return value; } },
      [load]: id => { assert.equal(id, rebuilt.renamed.get("ndjw")); return { [projects]: signal }; },
    };
    vm.runInNewContext(at(workspace) + "; result=__cucRspackWorkspace();", context);
    assert.equal(context.result, value);
    for (const key of ["location", "match", "navigate"]) {
      const name = resolution.modules.router.exports[resolution.profile.exports[key]];
      assert.ok(generated.includes("." + name), key);
    }
  });
}

test("history ignores unrelated first uses and back icon changes but verifies live bindings", () => {
  const fixture = fixtures.at(-1);
  const changed = chunksFor(fixture).map(entry => {
    if (entry.file === "gnsf.js") return { ...entry, source: entry.source
      .replace("function z(", 'function unrelated(){return [u.H(),d.YW(),n("added")]}function z(')
      .replace("asset:i.N", 'asset:n("different-icon").N') };
    if (entry.file === "ndjw.js") return { ...entry, source: entry.source
      .replace("n.d(t,{", 'var extra=n("added");n.d(t,{unused:()=>extra,') };
    return entry;
  });
  assert.match(changed[0].source, /unrelated/);
  assert.match(changed[0].source, /different-icon/);
  assert.match(changed[1].source, /unused:/);
  const result = resolveGraph(changed, { startupChat: true });
  assert.equal(result.modules.query.id, "u0fC");
  assert.equal(result.modules.workspace.exports[result.profile.exports.projects], "G");
  const mutate = (from, to) => changed.map(entry => ({ ...entry, source: entry.source.replace(from, to) }));
  assert.throws(() => resolveGraph(mutate("n.d(t,{Header", "u=d;n.d(t,{Header")), /reassigned/);
  assert.throws(() => resolveGraph(mutate("?.rootPaths[0]", "?.rootPaths[1]")), /workspace/);
  assert.throws(() => resolveGraph(mutate("LOCAL_PROJECTS)??{}", "LOCAL_PROJECTS)??[]")), /workspace/);
});

test("semantic edits and export mismatches cannot pass as harmless renames", () => {
  const rebuilt = rebuildRspack(fixtures[2]);
  const chunks = chunksFor(rebuilt);
  const changed = chunks.map(entry => ({ ...entry, source: entry.source.replace("isLoading:b", "differentLoading:b") }));
  assert.throws(() => resolveGraph(changed), /Unsupported/);
  const brokenExport = chunks.map(entry => entry.file === "ndjw.js"
    ? { ...entry, source: entry.source.replace("public_3:", "wrong_export:") } : entry);
  const resolution = resolveGraph(brokenExport);
  // Workspace has no native import edge from history; the actual producer's
  // renamed public alias must be used by generated code, not a stored name.
  assert.equal(resolution.modules.workspace.exports[resolution.profile.exports.projects], "wrong_export");
  const brokenConsumer = chunks.map(entry => entry.file === "u0fC.js"
    ? { ...entry, source: entry.source.replace(/\.public_\d+/, ".missing_export") } : entry);
  assert.throws(() => resolveGraph(brokenConsumer), /Unsupported/);
});

test("import edges disambiguate lookalikes; unresolved or conflicting modules are rejected", () => {
  const fixture = fixtures[2], chunks = chunksFor(fixture);
  const router = fixture.modules.eBxJ.replace(/^eBxJ\(/, "anotherRouter(");
  assert.equal(resolveGraph([...chunks, { file: "decoy.js", source: chunk(router) }]).modules.router.id, "eBxJ");
  const workspace = fixture.modules.ndjw.replace(/^ndjw\(/, "anotherWorkspace(");
  assert.throws(() => resolveGraph([...chunks, { file: "workspace-decoy.js", source: chunk(workspace) }]), /ambiguous workspace/);
  const conflict = fixture.modules.u0fC.replace("isLoading:b", "changedLoading:b");
  assert.throws(() => resolveGraph([...chunks, { file: "conflict.js", source: chunk(conflict) }]), /conflicting|Unsupported/);
});

test("version ranges select a generation, then only its structure is checked", async () => {
  const read = file => fs.readFile(path.join(__dirname, "fixtures", file), "utf8");
  const native = await read("codex-ide-header-26.1123.92249.txt");
  const historical = await read("codex-startup-26.1117-header.txt");
  const mixed = require("./fixtures/codex-mixed-26.1021.json");
  assert.equal(selectHistoryAdapter({ target: {}, source: native, options: {}, version: "26.1123.92249" }).adapter.id, "generation-4");
  assert.equal(selectHistoryAdapter({ target: { catalogPath: "./app-initial-83cfc9b74f22.js" }, source: historical, options: {}, version: "26.1117.31558" }).adapter.id, "generation-3");
  assert.equal(selectHistoryAdapter({ target: { splitHistory: true }, source: mixed.header.source, options: {}, version: "26.1021.22027" }).adapter.id, "generation-1");
  assert.throws(() => selectHistoryAdapter({ target: {}, source: native, options: {}, version: "26.1212.32238" }), /structure does not match/);
  assert.throws(() => selectHistoryAdapter({ target: { rspack: true }, source: chunk('changed(e,t,n){return "new integration contract"}'), options: {}, version: "26.1212.32238" }), /structure does not match/);
});

test("each generation range includes its lower bound and excludes its upper bound", () => {
  for (const [index, range] of ranges.entries()) {
    assert.equal(selectGeneration(range.min).id, range.adapter);
    if (range.maxExclusive !== null) {
      const parts = range.maxExclusive.split(".").map(Number); parts[2]--;
      assert.equal(selectGeneration(parts.join(".")).id, range.adapter);
      assert.equal(selectGeneration(range.maxExclusive).id, ranges[index + 1].adapter);
    }
  }
  assert.equal(selectGeneration("27.1.1").id, "generation-5");
  assert.equal(compareVersions("26.1201.10", "26.1201.9"), 1);
  assert.throws(() => selectGeneration("26.1007.21433"), /no adapter version range/);
});

test("version ranges have independent consecutive numbers even when their implementations are shared", () => {
  assert.deepEqual(ranges.map(range => range.adapter), ["generation-1", "generation-2", "generation-3", "generation-4", "generation-5"]);
  const earlier = selectGeneration("26.1111.21308"), later = selectGeneration("26.1120.50957");
  assert.equal(earlier.id, "generation-2");
  assert.equal(later.id, "generation-4");
  assert.notEqual(earlier, later);
  const registry = [{ id: "generation-1" }, { id: "generation-2" }, { id: "generation-3" }];
  for (const second of ["generation-1", "generation-3"]) {
    assert.throws(() => validateRanges([
      { min: "1.0.0", maxExclusive: "2.0.0", adapter: "generation-1" },
      { min: "2.0.0", maxExclusive: null, adapter: second },
    ], registry), /consecutive generation numbers/);
  }
});

test("invalid versions and overlapping or broken range registrations are rejected", () => {
  for (const version of [undefined, "fixture", "26.1201", "26.1201.1-beta", "26.1201.1\n", "26.01.1", "26.1.9007199254740992"])
    assert.throws(() => selectGeneration(version), /Unsupported Codex version/);
  const registry = [{ id: "generation-1" }, { id: "generation-2" }];
  assert.throws(() => validateRanges([
    { min: "1.0.0", maxExclusive: "3.0.0", adapter: "generation-1" },
    { min: "2.0.0", maxExclusive: null, adapter: "generation-2" },
  ], registry), /overlapping/);
  assert.throws(() => validateRanges([{ min: "2.0.0", maxExclusive: "1.0.0", adapter: "generation-1" }], registry), /reversed/);
  assert.throws(() => validateRanges([{ min: "1.0.0", maxExclusive: null, adapter: "missing" }], registry), /unknown/);
});

test("unregistered newer releases use the latest generation even with bounded, unordered ranges", () => {
  const registry = [{ id: "generation-1" }, { id: "generation-2" }];
  const table = [
    { min: "2.0.0", maxExclusive: "3.0.0", adapter: "generation-2" },
    { min: "1.0.0", maxExclusive: "1.5.0", adapter: "generation-1" },
  ];
  for (const version of ["3.0.0", "3.0.1", "27.1.1"])
    assert.equal(selectGeneration(version, table, registry).id, "generation-2");
  assert.equal(selectGeneration("1.4.9", table, registry).id, "generation-1");
  for (const version of ["0.9.9", "1.8.0"])
    assert.throws(() => selectGeneration(version, table, registry), /no adapter version range/);
});

test("unregistered future Codex selects the latest adapter and still validates its structure", () => {
  const source = chunk(fixtures.at(-1).modules.WjL2 ?? fixtures.at(-1).modules.njNY ?? fixtures.at(-1).modules.gnsf);
  for (const version of ["26.1216.99999", "27.1.1"]) {
    assert.equal(selectHistoryAdapter({ version, source, target: { rspack: true }, options: {} }).adapter.id, "generation-5");
    assert.throws(() => selectHistoryAdapter({ version, source: chunk('changed(e,t,n){return "unknown"}'), target: { rspack: true }, options: {} }), /selects generation-5, but its structure does not match/);
  }
});

test("a structural mismatch never falls back to another generation", () => {
  const calls = [];
  const registry = [
    { id: "generation-1", probe: () => { calls.push("a"); return null; } },
    { id: "generation-2", probe: () => { calls.push("b"); return {}; } },
  ];
  const table = [
    { min: "1.0.0", maxExclusive: "2.0.0", adapter: "generation-1" },
    { min: "2.0.0", maxExclusive: null, adapter: "generation-2" },
  ];
  assert.throws(() => selectHistoryAdapter({ version: "1.5.0" }, registry, table), /selects generation-1, but its structure does not match/);
  assert.deepEqual(calls, ["a"]);
});

test("startup traversal follows deeper graphs, breaks cycles and enforces a bound", async t => {
  const root = await fs.mkdtemp(path.join(__dirname, ".tmp-generation-graph-"));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  await fs.mkdir(path.join(root, "assets/async"), { recursive: true });
  for (let i = 1; i <= 5; i++) await fs.writeFile(path.join(root, `assets/async/${i}.part.js`), `export function next(r){r.e(${i === 5 ? 1 : i + 1})}`);
  const source = 'var modules={launch(e,t,r){r.e(1)}}; runtime.m=modules;runtime.u=id=>`assets/async/${id}.${({1:"part",2:"part",3:"part",4:"part",5:"part"})[id]}.js`;runtime.O(void 0,[],()=>runtime("launch"));';
  const layout = { root, entry: { source, ast: parse(source) } }, visited = [];
  await walkStartupChunks(layout, Infinity, ({ file }) => visited.push(file));
  assert.equal(visited.length, 5);
  await assert.rejects(walkStartupChunks(layout, Infinity, () => {}, { maxChunks: 3 }), /chunk limit/);
});
