"use strict";

const acorn = require("acorn");
const { createHash } = require("node:crypto");
const profiles = require("./structural-profiles.json");
const { fingerprint, matchProfile } = require("../../../compatibility/structural-match");
const { analyzeBindings } = require("../../../compatibility/binding-scopes");
const { visit } = require("../../../compatibility/visit");
const parse = source => acorn.parse(source, { ecmaVersion: "latest", sourceType: "module" });
const catalogCache = new Map();
const navigationCache = new Map();

function exportedBindings(ast) {
  const result = new Map();
  for (const node of ast.body.filter(n => n.type === "ExportNamedDeclaration")) {
    if (node.source) continue;
    for (const spec of node.specifiers) {
      const names = result.get(spec.local.name) ?? [];
      names.push(spec.exported.name);
      result.set(spec.local.name, names);
    }
  }
  return result;
}

function reactFactoryFromInitializer(initializer) {
  const namespaces = new Set(), factories = new Set();
  visit(initializer, node => {
    if (node.type === "MemberExpression" && !node.computed && node.property.name === "memo" && node.object.type === "Identifier") namespaces.add(node.object.name);
  });
  visit(initializer, node => {
    if (node.type === "AssignmentExpression" && node.operator === "=" && namespaces.has(node.left.name) &&
        node.right.type === "CallExpression" && node.right.callee.type === "Identifier" && node.right.arguments.length === 0) factories.add(node.right.callee.name);
  });
  if (factories.size !== 1) throw Error("Unsupported IDE React namespace initialization.");
  return [...factories][0];
}

function reviewedCatalog(id) {
  const profile = profiles.find(p => p.id === id);
  if (!profile) return null;
  return { id, exports: Object.fromEntries(Object.entries(profile.catalog).map(([role, name]) => [role, profile.catalogExports[name]])) };
}

function provenBindings(ast, nodes, includeImports = false) {
  const scopes = analyzeBindings(ast), names = new Set();
  if (includeImports) for (const node of ast.body.filter(item => item.type === "ImportDeclaration")) node.specifiers.forEach(spec => names.add(spec.local.name));
  for (const root of nodes) {
    const binding = root.id && scopes.resolve(root.id);
    if (binding?.scope === scopes.moduleScope) names.add(binding.name);
    visit(root, node => {
      if (node.type !== "AssignmentExpression" || node.operator !== "=" || node.left.type !== "Identifier") return;
      const target = scopes.resolve(node.left);
      if (target?.scope === scopes.moduleScope) names.add(target.name);
    });
  }
  return [...names].sort();
}

function hasModuleReferences(signature, scopes) {
  return [...signature.references.flat(), ...signature.ambientReferences].every(id => {
    const binding = scopes.resolve(id);
    return !binding || binding.scope === scopes.moduleScope;
  });
}

function projectCandidates(ast, exports) {
  const scopes = analyzeBindings(ast), nodes = [];
  // Bundles declare the catalog atom either directly or inside their lazy
  // initializer. Both forms describe the same binding and initializer.
  visit(ast, node => {
    const id = node.type === "VariableDeclarator" ? node.id : node.type === "AssignmentExpression" && node.operator === "=" ? node.left : null;
    const init = node.type === "VariableDeclarator" ? node.init : node.right;
    const body = init?.type === "CallExpression" && init.arguments.find(arg => arg.type === "ArrowFunctionExpression")?.body;
    if (id?.type !== "Identifier" || body?.type !== "LogicalExpression" || body.operator !== "??" || body.right.type !== "ObjectExpression" || body.right.properties.length) return;
    const binding = scopes.resolve(id);
    if (binding?.scope !== scopes.moduleScope || !exports.has(binding.name)) return;
    const candidate = { type: "VariableDeclarator", id, init };
    const signature = fingerprint(candidate);
    if (hasModuleReferences(signature, scopes)) nodes.push({ node: candidate, signature });
  });
  return nodes;
}

function discoverCatalog(source, { directoryFilter = true, pins = true } = {}) {
  const key = directoryFilter + ":" + pins + ":" + createHash("sha256").update(source).digest("hex");
  if (catalogCache.has(key)) return catalogCache.get(key);
  let ast;
  try { ast = parse(source); } catch { throw Error("Unsupported IDE workspace/pin module syntax."); }
  const exports = exportedBindings(ast);
  const nodes = ast.body.filter(n => n.type === "FunctionDeclaration").map(node => ({ node, signature: fingerprint(node) }));
  nodes.push(...projectCandidates(ast, exports));
  const results = [];
  for (const profile of profiles) {
    const patterns = Object.fromEntries(Object.entries(profile.catalogPatterns).filter(([role]) => role === "projects" ? directoryFilter : pins));
    const match = matchProfile(nodes, patterns, profile.catalogRenamable);
    if (!match) continue;
    const roles = {};
    let valid = true;
    for (const [role, reference] of Object.entries(profile.catalog)) {
      if (role === "projects" ? !directoryFilter : !pins) continue;
      const actual = match.bindings[reference], aliases = exports.get(actual);
      if (!aliases || aliases.length !== 1) { valid = false; break; }
      roles[role] = aliases[0];
    }
    if (valid) results.push({ id: profile.id, exports: roles, bindings: match.bindings, structural: true });
  }
  // Equivalent reviewed profiles can describe the same graph after renaming.
  const distinct = new Map(results.map(result => [JSON.stringify(result.exports), result]));
  if (distinct.size !== 1) throw Error("Unsupported IDE workspace/pin structure: expected one reviewed binding graph.");
  const result = distinct.values().next().value;
  if (catalogCache.size >= 4) catalogCache.delete(catalogCache.keys().next().value);
  catalogCache.set(key, result);
  return result;
}

function discoverHeader(source, catalog) {
  const ast = parse(source);
  const nodes = ast.body.filter(n => n.type === "FunctionDeclaration").map(node => ({ node, signature: fingerprint(node) }));
  const imports = new Map(ast.body.filter(n => n.type === "ImportDeclaration").flatMap(node => node.specifiers.map(spec => [spec.local.name, { node, spec }])));
  const results = [];
  for (const profile of profiles) {
    // Catalog matches can be shared by equivalent profiles. The header graph
    // and its import edges, rather than the version string, decide the result.
    const match = matchProfile(nodes, profile.header, profile.headerRenamable);
    if (!match) continue;
    let valid = true;
    const roles = catalog?.exports ?? reviewedCatalog(profile.id).exports;
    const referenceCatalogExports = new Map(Object.entries(profile.catalog).map(([role, local]) => [profile.catalogExports[local], role]));
    const matchedImports = {};
    for (const reference of profile.imports) {
      if (!Object.hasOwn(match.bindings, reference.local)) continue;
      const actual = imports.get(match.bindings[reference.local]);
      const catalogRole = referenceCatalogExports.get(reference.imported);
      if (!actual || actual.spec.type !== "ImportSpecifier" ||
          (catalogRole ? actual.spec.imported.name !== roles[catalogRole] : actual.spec.imported.name !== reference.imported)) { valid = false; break; }
      matchedImports[reference.local] = actual;
    }
    if (!valid) continue;
    // All references to an original module must still come from one actual
    // module; separate original modules must not silently collapse together.
    const modules = new Map(), reverseModules = new Map();
    for (const reference of profile.imports) {
      const actual = matchedImports[reference.local];
      if (!actual) continue;
      const file = actual.node.source.value;
      if (modules.has(reference.module) && modules.get(reference.module) !== file || reverseModules.has(file) && reverseModules.get(file) !== reference.module) { valid = false; break; }
      modules.set(reference.module, file); reverseModules.set(file, reference.module);
    }
    if (!valid) continue;
    const bindings = Object.fromEntries(Object.entries(profile.bindings).map(([role, reference]) => [role, match.bindings[reference]]));
    if (bindings.c !== reactFactoryFromInitializer(match.matched.Wt)) continue;
    bindings.Zt = match.matched.Zt.id.name;
    const main = matchedImports[profile.bindings.De]?.node, react = matchedImports[profile.bindings.c]?.node;
    if (!main || !react || !/^\.\/app-initial-[\w-]+\.js$/.test(main.source.value) || !/^\.\/app-initial-[\w-]+\.js$/.test(react.source.value)) continue;
    results.push({ id: profile.id, functions: match.matched, bindings, main, react, query: match.bindings[profile.query], exports: roles, navigation: profile.router, structural: true });
  }
  const distinct = new Map(results.map(result => [JSON.stringify([result.bindings, result.query, result.exports, result.navigation]), result]));
  if (distinct.size !== 1) throw Error("Unsupported IDE directory-filter structure: expected one reviewed header graph.");
  return distinct.values().next().value;
}

function discoverNavigation(source) {
  const key = createHash("sha256").update(source).digest("hex");
  if (navigationCache.has(key)) return navigationCache.get(key);
  const ast = parse(source), exports = exportedBindings(ast);
  const nodes = ast.body.filter(n => n.type === "FunctionDeclaration").map(node => ({ node, signature: fingerprint(node) }));
  const candidates = new Set();
  for (const profile of profiles) {
    const expected = profile.navigationPattern;
    for (const item of nodes) {
      if (!exports.has(item.node.id.name) || item.signature.hash !== expected.hash) continue;
      const branch = item.node.body.body.find(node => node.type === "ReturnStatement")?.argument;
      const helpers = [branch?.consequent?.callee?.name, branch?.alternate?.callee?.name];
      if (nodes.some(node => helpers.includes(node.node.id.name))) continue;
      // Exact external edges permit local/own-name/export renaming without
      // guessing the meaning of opaque data/plain navigation functions.
      const own = profile.navigationName;
      if (expected.globals.every((name, i) => name === own || name === item.signature.globals[i])) candidates.add(item.node.id.name);
    }
    if (profile.navigationGraph) {
      const match = matchProfile(nodes, profile.navigationGraph, profile.navigationRenamable);
      if (match && exports.has(match.matched.hook.id.name)) candidates.add(match.matched.hook.id.name);
    }
  }
  if (candidates.size !== 1) throw Error("Unsupported IDE startup-chat navigation hook: expected one reviewed structure.");
  const aliases = exports.get([...candidates][0]);
  if (aliases.length !== 1) throw Error("Unsupported IDE startup-chat navigation hook: ambiguous exports.");
  if (navigationCache.size >= 4) navigationCache.delete(navigationCache.keys().next().value);
  navigationCache.set(key, aliases[0]);
  return aliases[0];
}

const reviewedHeader = id => profiles.find(profile => profile.id === id);
module.exports = { discoverCatalog, discoverHeader, discoverNavigation, reviewedCatalog, reviewedHeader, reactFactoryFromInitializer, provenBindings, exportedBindings, projectCandidates };
