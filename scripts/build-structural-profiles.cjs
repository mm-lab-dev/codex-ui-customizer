"use strict";

// Rebuild only after reviewing the native fixture changes. Generated profiles
// contain fingerprints and binding relationships, not executable native code.
const fs = require("node:fs");
const path = require("node:path");
const acorn = require("acorn");
const { fingerprint } = require("../src/compatibility/structural-match");
const { reactFactoryFromInitializer, provenBindings } = require("../src/features/history/adapters/directory-filter-structure");
const root = path.resolve(__dirname, "..");
const parse = source => acorn.parse(source, { ecmaVersion: "latest", sourceType: "module" });
const read = name => fs.readFileSync(path.join(root, "test/fixtures", name), "utf8");
const exportsOf = ast => Object.fromEntries(ast.body.filter(n => n.type === "ExportNamedDeclaration").flatMap(n => n.specifiers).map(n => [n.local.name, n.exported.name]));
const variants = [
  { id: "26.1120", template: { Pt: "Mt", pt: "dt", zt: "Rt", Zt: "Zt", Wt: "Wt", Ft: "Nt", _t: "ht" },
    bindings: { Pt: "Mt", pt: "dt", zt: "Rt", De: "we", c: "r", y: "d", w: "x", Fe: "q", g: "k", C: "S", d: "p", n: "s", F: "N", qe: "be", j: "j" },
    catalog: { projects: "Vy", pins: "YE", init: "XE", host: "ZE", bridge: "zg", state: "xbt", update: "mbt", rpc: "y_", set: "G$" },
    catalogFunctions: { pinInit: "XE", update: "mbt", rpc: "y_", set: "G$", stateInit: "Oy", host: "ZE" }, query: "te", router: "DR" },
  { id: "26.1123", template: { Pt: "Mt", pt: "dt", zt: "Rt", Zt: "Zt", Wt: "Wt", Ft: "Nt", _t: "ht" },
    bindings: { Pt: "Mt", pt: "dt", zt: "Rt", De: "F", c: "Xe", y: "W", w: "Fe", Fe: "o", g: "ze", C: "q", d: "$e", n: "et", F: "le", qe: "a", j: "De" },
    catalog: { projects: "rb", pins: "oD", init: "sD", host: "cD", bridge: "Yg", state: "Vbt", update: "Pbt", rpc: "j_", set: "U$" },
    catalogFunctions: { pinInit: "sD", update: "Pbt", rpc: "j_", set: "U$", stateInit: "Hy", host: "cD" }, query: "ue", router: "cz" },
  { id: "26.1123.92249", template: { Pt: "Mt", pt: "dt", zt: "Rt", Zt: "Zt", Wt: "Wt", Ft: "Nt", _t: "ht" },
    bindings: { Pt: "Mt", pt: "dt", zt: "Rt", De: "te", c: "We", y: "J", w: "Fe", Fe: "M", g: "Le", C: "K", d: "et", n: "tt", F: "ve", qe: "ee", j: "Ae" },
    catalog: { projects: "db", pins: "gD", init: "_D", host: "vD", bridge: "s_", state: "Nbt", update: "Ebt", rpc: "V_", set: "W$" },
    catalogFunctions: { pinInit: "_D", update: "Ebt", rpc: "V_", set: "W$", stateInit: "Xy", host: "vD" }, query: "ce", router: "cz" },
];

for (const variant of variants) {
  const header = read(`codex-ide-header-${variant.id}.txt`), ast = parse(header);
  const functions = new Map(ast.body.filter(n => n.type === "FunctionDeclaration").map(n => [n.id.name, n]));
  if (variant.bindings.c !== reactFactoryFromInitializer(functions.get(variant.template.Wt))) throw Error(`Wrong React factory for ${variant.id}`);
  const metadataInit = [...functions.values()].find(n => { const body = header.slice(n.start, n.end); return body.includes("isConversationInProgress") && body.includes(".summary"); });
  const roles = { ...variant.template, title: "en", metadata: metadataInit.id.name, search: "yt", history: "Gt" };
  variant.header = Object.fromEntries(Object.entries(roles).map(([role, name]) => [role, fingerprint(functions.get(name))]));
  variant.headerRenamable = provenBindings(ast, Object.values(roles).map(name => functions.get(name)), true);
  variant.imports = ast.body.filter(n => n.type === "ImportDeclaration").flatMap(n => n.specifiers.map(spec => ({ local: spec.local.name, imported: spec.imported?.name, module: n.source.value })));
  const catalog = parse(read(`codex-ide-catalog-${variant.id}.txt`));
  variant.catalogExports = exportsOf(catalog);
  const project = catalog.body.filter(n => n.type === "VariableDeclaration").flatMap(n => n.declarations).find(n => n.id.name === variant.catalog.projects);
  variant.catalogPatterns = { projects: fingerprint(project) };
  for (const [role, name] of Object.entries(variant.catalogFunctions)) variant.catalogPatterns[role] = fingerprint(catalog.body.find(n => n.id?.name === name));
  variant.catalogRenamable = provenBindings(catalog, [project, ...Object.values(variant.catalogFunctions).map(name => catalog.body.find(n => n.id?.name === name))]);
  const router = parse(read(`codex-ide-router-${variant.id}.txt`));
  const navigation = router.body.find(n => n.type === "FunctionDeclaration");
  variant.navigationName = navigation.id.name;
  variant.navigationPattern = fingerprint(navigation);
  const branch = navigation.body.body.find(node => node.type === "ReturnStatement").argument;
  const navigationRoles = { data: branch.consequent.callee.name, plain: branch.alternate.callee.name, hook: navigation.id.name };
  variant.navigationGraph = Object.fromEntries(Object.entries(navigationRoles).map(([role, name]) =>
    [role, fingerprint(router.body.find(node => node.id?.name === name))]));
  variant.navigationRenamable = provenBindings(router, router.body.filter(node => node.type === "FunctionDeclaration"));
  // Query/identity imports must also be represented by the matched graph.
  const captured = new Set(Object.values(variant.header).flatMap(p => p.globals));
  for (const name of [...Object.values(variant.bindings), variant.query]) if (!captured.has(name)) throw Error(`Uncovered header binding: ${variant.id}/${name}`);
}
fs.writeFileSync(path.join(root, "src", "features", "history", "adapters", "structural-profiles.json"), JSON.stringify(variants, null, 2) + "\n");
console.log(`Built ${variants.length} reviewed structural profiles.`);
