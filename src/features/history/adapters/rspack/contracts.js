"use strict";

const { visit } = require("../../../../compatibility/visit");

// Build a comparison-only factory. Follow lexical references from the public
// entry point, so unrelated declarations and their import order have no slots.
function contractFactory(node, role, bindings, exportKeys, reference) {
  const declarations = new Map(), exports = [];
  const has = (tree, predicate) => {
    let found = false;
    visit(tree, item => { if (predicate(item)) found = true; });
    return found;
  };
  const reads = (tree, name) => has(tree, item =>
    item.type === "MemberExpression" && !item.computed && item.property.name === name);
  // The project selector is verified in full. Only the path access contract
  // matters in the separate selected-project consumer.
  const projectPath = item => item.type === "MemberExpression" && item.computed &&
    item.property.value === 0 && item.object.property?.name === "rootPaths" &&
    !item.object.computed && item.object.object.computed &&
    item.object.object.property?.property?.name === "projectId" &&
    item.object.object.object?.type === "CallExpression" &&
    reads(item.object.object.object, "LOCAL_PROJECTS");
  if (role === "workspace" && !has(node, projectPath))
    throw Error("Unsupported IDE Rspack workspace module structure.");
  for (const statement of node.body.body) {
    if (statement.type === "FunctionDeclaration") declarations.set(statement, statement);
    for (const item of statement.declarations ?? []) {
      declarations.set(item, { ...statement, declarations: [item] });
    }
    const call = statement.expression;
    if (call?.type !== "CallExpression") continue;
    for (const object of call.arguments) {
      for (const property of object.properties ?? []) {
        if (!exportKeys.has(property.key)) continue;
        const ref = property.value.body;
        const target = ref?.type === "Identifier" && bindings.resolve(ref)?.definitions;
        if (target?.length !== 1) continue;
        const entry = target[0];
        if (role === "history" ? entry.type !== "FunctionDeclaration" :
          !reads(entry, "LOCAL_PROJECTS") || !has(entry, item => item.operator === "??" &&
            item.right.type === "ObjectExpression" && !item.right.properties.length)) continue;
        exports.push({ ...statement, expression: { ...call, arguments: [call.arguments[0],
          { ...object, properties: [property] }] } });
      }
    }
  }
  if (exports.length !== 1)
    throw Error("Unsupported IDE Rspack " + role + " module structure.");
  const body = [...exports], seen = new Set();
  function include(definition) {
    if (seen.has(definition)) return;
    seen.add(definition);
    // The native back button is passed through unchanged. Its icon and tooltip
    // implementation do not participate in history, search or navigation hooks.
    if (role === "history" && definition.type === "FunctionDeclaration" &&
        reads(definition, "backButton") && has(definition, item => item.value === "aria-label")) {
      body.push({ ...definition, body: { ...definition.body, body: [] } });
      return;
    }
    body.push(declarations.get(definition));
    follow(definition);
  }
  function follow(tree) {
    visit(tree, (item, parent, key) => {
      if (item.type !== "Identifier" || !reference(parent, key)) return;
      const defs = bindings.resolve(item)?.definitions;
      if (!defs?.some(def => declarations.has(def))) return;
      if (defs.length !== 1) throw Error("Unsupported Rspack ambiguous binding.");
      include(defs[0]);
    });
  }
  follow(exports[0]);
  visit(node, item => {
    const target = item.type === "AssignmentExpression" ? item.left :
      item.type === "UpdateExpression" ? item.argument : null;
    if (target?.type === "Identifier" && bindings.resolve(target)?.definitions.some(def => seen.has(def)))
      throw Error("Unsupported Rspack reassigned dependency.");
  });
  return { ...node, body: { ...node.body, body } };
}

module.exports = {
  history: (node, ...args) => contractFactory(node, "history", ...args),
  workspace: (node, ...args) => contractFactory(node, "workspace", ...args),
};
