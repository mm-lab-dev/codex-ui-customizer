"use strict";

const { factories, parse } = require("../../src/webview/rspack-modules");
const { describeFactory } = require("../../src/webview/rspack-graph");
const { visit } = require("../../src/compatibility/visit");

// Rename every module ID, including opaque dependencies, plus every public
// export of the reviewed producers and all corresponding consumer references.
function rebuildRspack(fixture, { exports = true, reorderImports = false } = {}) {
  const sources = Object.fromEntries(Object.entries(fixture.modules).map(([id, text]) =>
    [id, `export const __webpack_modules__={${text}};`]));
  const descriptions = Object.fromEntries(Object.entries(sources).map(([id, source]) =>
    [id, describeFactory(factories(parse(source))[0].value)]));
  const ids = [...new Set([...Object.keys(sources), ...Object.values(descriptions).flatMap(description => description.imports)])];
  const renamed = new Map(ids.map((id, index) => [id, `module_${index}`]));
  const exportNames = Object.fromEntries(Object.entries(descriptions).map(([id, description]) =>
    [id, new Map(description.exports.map((name, index) => [name, `public_${index}`]))]));
  const modules = {};
  for (const [id, source] of Object.entries(sources)) {
    const description = descriptions[id], property = factories(parse(source))[0];
    const edits = [[property.key.start, property.key.end, renamed.get(id)]];
    for (const [literal, index] of description.calls) edits.push([literal.start, literal.end, JSON.stringify(renamed.get(description.imports[index]))]);
    if (exports) {
      for (const key of description.exportKeys) edits.push([key.start, key.end, exportNames[id].get(key.name ?? key.value)]);
      visit(description.node, node => {
        if (node.type !== "MemberExpression" || node.computed || node.object.type !== "Identifier") return;
        const index = description.importedBindings.get(description.bindings.resolve(node.object));
        const mapped = exportNames[description.imports[index]]?.get(node.property.name);
        if (mapped) edits.push([node.property.start, node.property.end, mapped]);
      });
    }
    let result = source;
    for (const [start, end, replacement] of edits.sort((a, b) => b[0] - a[0])) result = result.slice(0, start) + replacement + result.slice(end);
    if (reorderImports) {
      const factory = factories(parse(result))[0].value, current = describeFactory(factory), changes = [];
      const imports = [...current.namespaces].reverse().map(([node, value]) => `${value.kind} ${result.slice(node.start, node.end)};`).join("\n");
      for (const statement of factory.body.body) {
        if (statement.type !== "VariableDeclaration" || !statement.declarations.some(node => current.namespaces.has(node))) continue;
        const retained = statement.declarations.filter(node => !current.namespaces.has(node));
        changes.push([statement.start, statement.end, retained.length ? `${statement.kind} ${retained.map(node => result.slice(node.start, node.end)).join(",")};` : ""]);
      }
      changes.push([factory.body.start + 1, factory.body.start + 1, imports]);
      for (const [start, end, replacement] of changes.sort((a, b) => b[0] - a[0] || b[1] - a[1])) result = result.slice(0, start) + replacement + result.slice(end);
    }
    // Keep fixture lookup keys; only bundled code knows the renamed IDs.
    modules[id] = result.slice(result.indexOf("{") + 1, result.lastIndexOf("}"));
  }
  return { ...fixture, modules, renamed };
}

module.exports = { rebuildRspack };
