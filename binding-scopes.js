"use strict";

// Resolve identifiers against declarations in the complete module. Detached
// function fingerprints cannot tell a lazy module assignment from a write to
// a same-spelled parameter or block-local variable.
function analyzeBindings(program) {
  const contexts = new WeakMap(), declarations = new WeakMap();
  const moduleScope = { parent: null, kind: "module", names: new Map() };
  const scope = (parent, kind) => ({ parent, kind, names: new Map() });
  function define(id, current, definition) {
    if (!id) return;
    if (id.type === "Identifier") {
      let binding = current.names.get(id.name);
      if (!binding) { binding = { name: id.name, scope: current, definitions: [] }; current.names.set(id.name, binding); }
      binding.definitions.push(definition);
      contexts.set(id, current); declarations.set(id, binding);
    } else if (id.type === "RestElement") define(id.argument, current, definition);
    else if (id.type === "AssignmentPattern") define(id.left, current, definition);
    else if (id.type === "ArrayPattern") id.elements.forEach(child => define(child, current, definition));
    else if (id.type === "ObjectPattern") id.properties.forEach(child => define(child.type === "RestElement" ? child.argument : child.value, current, definition));
  }
  function patternExpressions(node, current) {
    if (!node) return;
    if (node.type === "AssignmentPattern") { patternExpressions(node.left, current); walk(node.right, current); }
    else if (node.type === "RestElement") patternExpressions(node.argument, current);
    else if (node.type === "ArrayPattern") node.elements.forEach(child => patternExpressions(child, current));
    else if (node.type === "ObjectPattern") node.properties.forEach(child => {
      if (child.computed) walk(child.key, current);
      patternExpressions(child.type === "RestElement" ? child.argument : child.value, current);
    });
  }
  function walk(node, current) {
    if (!node?.type) return;
    contexts.set(node, current);
    if (node.type === "FunctionDeclaration" || node.type === "FunctionExpression" || node.type === "ArrowFunctionExpression") {
      if (node.type === "FunctionDeclaration") define(node.id, current, node);
      const parameters = scope(current, "parameters"), body = scope(parameters, "function");
      if (node.type === "FunctionExpression") define(node.id, parameters, node);
      node.params.forEach(param => define(param, parameters, node));
      node.params.forEach(param => patternExpressions(param, parameters));
      walk(node.body, body);
      return;
    }
    if (node.type === "ImportDeclaration") { node.specifiers.forEach(spec => define(spec.local, current, spec)); return; }
    if (node.type === "VariableDeclaration") {
      let target = current;
      if (node.kind === "var") while (!["function", "module", "static"].includes(target.kind)) target = target.parent;
      for (const item of node.declarations) {
        contexts.set(item, current); define(item.id, target, item);
        patternExpressions(item.id, current); walk(item.init, current);
      }
      return;
    }
    if (node.type === "ClassDeclaration" || node.type === "ClassExpression") {
      if (node.type === "ClassDeclaration") define(node.id, current, node);
      const inner = scope(current, "class");
      if (node.type === "ClassExpression") define(node.id, inner, node);
      walk(node.superClass, inner); walk(node.body, inner); return;
    }
    if (node.type === "SwitchStatement") {
      walk(node.discriminant, current);
      const inner = scope(current, "block"); node.cases.forEach(item => walk(item, inner)); return;
    }
    if (["BlockStatement", "StaticBlock", "CatchClause", "ForStatement", "ForInStatement", "ForOfStatement"].includes(node.type)) {
      current = scope(current, node.type === "StaticBlock" ? "static" : "block"); contexts.set(node, current);
      if (node.type === "CatchClause") define(node.param, current, node);
    }
    for (const [key, value] of Object.entries(node)) {
      if (node.type === "CatchClause" && key === "param") { patternExpressions(value, current); continue; }
      if (Array.isArray(value)) value.forEach(child => walk(child, current));
      else if (value?.type) walk(value, current);
    }
  }
  walk(program, moduleScope);
  function resolve(id) {
    if (declarations.has(id)) return declarations.get(id);
    for (let current = contexts.get(id); current; current = current.parent) if (current.names.has(id.name)) return current.names.get(id.name);
    return null;
  }
  return { resolve, moduleScope };
}

module.exports = { analyzeBindings };
