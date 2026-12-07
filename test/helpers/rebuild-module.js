"use strict";

const acorn = require("acorn");
const stable = new Set("Object Array Map Set WeakMap Promise Symbol Error TypeError Date Math JSON String Number Boolean RegExp Intl URL URLSearchParams DOMException window document navigator globalThis console undefined Infinity NaN setTimeout clearTimeout CustomEvent Event".split(" "));

// Simulate a rebuild with an injective rename, independently of the production
// scope/fingerprint implementation. Property/API names remain unchanged.
function rebuildModule(source, { prefix = "build_", names = {}, onlyKnown = false, exports: renameExports = false, dependencies = {}, paths = {} } = {}) {
  const ast = acorn.parse(source, { ecmaVersion: "latest", sourceType: "module" });
  const edits = new Map(), publicNames = {};
  const edit = (node, value) => edits.set(`${node.start}:${node.end}`, [node.start, node.end, value]);
  const rename = name => stable.has(name) || name.startsWith("__cuc") || onlyKnown && !Object.hasOwn(names, name) ? name : names[name] ??= `${prefix}${Object.keys(names).length}`;
  function walk(node, parent, key) {
    if (!node?.type) return;
    if (node.type === "Identifier") {
      if ((parent?.type === "MemberExpression" && key === "property" || ["Property", "MethodDefinition"].includes(parent?.type) && key === "key") && !parent.computed) return;
      if (parent?.type === "ImportSpecifier" && key === "imported" || parent?.type === "ExportSpecifier" && key === "exported") return;
      const value = rename(node.name);
      if (value === node.name) return;
      if (parent?.type === "ImportSpecifier" && parent.local.start === parent.imported.start) edit(node, `${node.name} as ${value}`);
      else if (parent?.type === "ExportSpecifier" && parent.local.start === parent.exported.start) edit(node, `${value} as ${node.name}`);
      else edit(node, parent?.type === "Property" && parent.shorthand ? `${node.name}:${value}` : value);
      return;
    }
    if (node.type === "ImportDeclaration") {
      for (const spec of node.specifiers) {
        const imported = dependencies[node.source.value]?.[spec.imported?.name];
        if (imported) edit(spec.imported, imported);
      }
    }
    if (node.type === "ExportNamedDeclaration" && renameExports) {
      for (const spec of node.specifiers) {
        const value = publicNames[spec.exported.name] = `${prefix}export_${Object.keys(publicNames).length}`;
        edit(spec.exported, value);
      }
    }
    if (node.type === "Literal" && Object.hasOwn(paths, node.value)) edit(node, JSON.stringify(paths[node.value]));
    for (const [field, value] of Object.entries(node)) {
      if (Array.isArray(value)) value.forEach(child => walk(child, node, field));
      else if (value?.type) walk(value, node, field);
    }
  }
  walk(ast);
  for (const [start, end, value] of [...edits.values()].sort((a, b) => b[0] - a[0])) source = source.slice(0, start) + value + source.slice(end);
  acorn.parse(source, { ecmaVersion: "latest", sourceType: "module" });
  return { source, names, exports: publicNames };
}

function rebuildReviewed(source, layout, kind, options = {}) {
  const profile = require("../../src/features/history/adapters/structural-profiles.json").find(item => item.id === layout);
  const patterns = kind === "header" ? profile.header : kind === "catalog" ? profile.catalogPatterns : profile.navigationGraph;
  const allowed = new Set(profile[`${kind}Renamable`]);
  // An unresolved dependency in these deliberately partial fixtures has no
  // declaration we can rename consistently. Keep that boundary unchanged.
  const fixed = Object.fromEntries(Object.values(patterns).flatMap(pattern => pattern.globals).filter(name => !allowed.has(name)).map(name => [name, name]));
  return rebuildModule(source, { ...options, names: { ...fixed, ...options.names } });
}

module.exports = { rebuildModule, rebuildReviewed };
