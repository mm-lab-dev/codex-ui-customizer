"use strict";

const { createHash } = require("node:crypto");

// These names denote ambient APIs, not bundler-owned bindings. Renaming one
// changes the meaning of the program and must change its fingerprint.
const AMBIENT = new Set(("undefined Infinity NaN window document navigator globalThis console " +
  "Object Array Map Set WeakMap WeakSet Promise Symbol Error TypeError RangeError Date Math JSON " +
  "String Number Boolean BigInt RegExp Intl URL URLSearchParams AbortController DOMException " +
  "CustomEvent Event setTimeout clearTimeout setInterval clearInterval requestAnimationFrame " +
  "cancelAnimationFrame queueMicrotask fetch encodeURIComponent decodeURIComponent encodeURI decodeURI " +
  "eval Function Reflect Proxy parseInt parseFloat isNaN isFinite structuredClone AggregateError " +
  "ArrayBuffer SharedArrayBuffer DataView Atomics WebAssembly WeakRef FinalizationRegistry " +
  "Int8Array Uint8Array Uint8ClampedArray Int16Array Uint16Array Int32Array Uint32Array Float32Array Float64Array BigInt64Array BigUint64Array").split(" "));

function fingerprint(root) {
  const scopes = new WeakMap(), bindings = new WeakMap();
  let serial = 0;
  const moduleScope = { parent: null, names: new Map(), functionScope: true };
  const scope = (parent, functionScope = false) => ({ parent, names: new Map(), functionScope });
  function declare(node, current) {
    if (!node) return;
    if (node.type === "Identifier") {
      if (current === moduleScope) return;
      if (!current.names.has(node.name)) current.names.set(node.name, serial++);
      bindings.set(node, current.names.get(node.name));
    } else if (node.type === "RestElement") declare(node.argument, current);
    else if (node.type === "AssignmentPattern") declare(node.left, current);
    else if (node.type === "ArrayPattern") node.elements.forEach(item => declare(item, current));
    else if (node.type === "ObjectPattern") node.properties.forEach(item => declare(item.type === "RestElement" ? item.argument : item.value, current));
  }
  function prepare(node, current) {
    if (!node || typeof node !== "object") return;
    if (/^(FunctionDeclaration|FunctionExpression|ArrowFunctionExpression)$/.test(node.type)) {
      if (node.type === "FunctionDeclaration") declare(node.id, current);
      const inner = scope(current, true);
      scopes.set(node, inner);
      if (node.type === "FunctionExpression") declare(node.id, inner);
      node.params.forEach(param => declare(param, inner));
      node.params.forEach(param => prepare(param, inner));
      prepare(node.body, inner);
      return;
    }
    if (node.type === "BlockStatement" || node.type === "CatchClause" || node.type === "ForStatement" || node.type === "ForOfStatement" || node.type === "ForInStatement" || node.type === "SwitchStatement") {
      current = scope(current);
      scopes.set(node, current);
      if (node.type === "CatchClause") declare(node.param, current);
    }
    if (node.type === "VariableDeclaration") {
      let target = current;
      if (node.kind === "var") while (!target.functionScope) target = target.parent;
      node.declarations.forEach(item => declare(item.id, target));
    }
    if (node.type === "ClassDeclaration") declare(node.id, current);
    for (const [key, value] of Object.entries(node)) {
      if (["start", "end", "loc", "range"].includes(key)) continue;
      if (Array.isArray(value)) value.forEach(child => prepare(child, current));
      else if (value?.type) prepare(value, current);
    }
  }
  prepare(root, moduleScope);
  const globals = [], globalIds = new Map(), references = [], ambientReferences = [];
  function identifier(node, current, parent, key) {
    const property = (parent?.type === "MemberExpression" || parent?.type === "Property" || parent?.type === "MethodDefinition" || parent?.type === "PropertyDefinition") &&
      key === (parent.type === "MemberExpression" ? "property" : "key") && !parent.computed;
    if (property || parent?.type === "MetaProperty" || parent?.type === "LabeledStatement" ||
        (parent?.type === "BreakStatement" || parent?.type === "ContinueStatement") && key === "label") return ["name", node.name];
    if (bindings.has(node)) return ["local", bindings.get(node)];
    for (let at = current; at; at = at.parent) if (at.names.has(node.name)) return ["local", at.names.get(node.name)];
    if (AMBIENT.has(node.name)) { ambientReferences.push(node); return ["ambient", node.name]; }
    if (!globalIds.has(node.name)) { globalIds.set(node.name, globals.length); globals.push(node.name); references.push([]); }
    references[globalIds.get(node.name)].push(node);
    return ["external", globalIds.get(node.name)];
  }
  function canonical(node, current, parent, key) {
    if (typeof node === "number" && !Number.isFinite(node)) return { number: String(node) };
    if (node == null || typeof node !== "object") return typeof node === "bigint" ? String(node) + "n" : node;
    if (Array.isArray(node)) return node.map(child => canonical(child, current, parent, key));
    // A declaration's name belongs to its parent, while params/body use the
    // function scope. Binding IDs already identify nested declarations.
    current = scopes.get(node) ?? current;
    if (node.type === "Identifier") return identifier(node, current, parent, key);
    const result = {};
    for (const field of Object.keys(node).sort()) {
      if (["start", "end", "loc", "range", "raw", "shorthand"].includes(field)) continue;
      result[field] = canonical(node[field], current, node, field);
    }
    return result;
  }
  const hash = createHash("sha256").update(JSON.stringify(canonical(root, moduleScope))).digest("hex");
  return Object.defineProperties({ hash, globals }, { references: { value: references }, ambientReferences: { value: ambientReferences } });
}

// A profile's functions must have unique matches, with a bijective mapping of
// shared external bindings. Similar-looking functions are never tie-broken by
// their location, minified name, or a best-effort score.
// Only names anchored by reviewed declarations/assignments/import edges may
// change. Untracked callees keep their names instead of gaining a guessed role.
function matchProfile(nodes, profile, renamable = []) {
  const allowed = new Set(renamable);
  const forward = new Map(), reverse = new Map(), matched = {};
  for (const [role, expected] of Object.entries(profile)) {
    const candidates = nodes.filter(item => item.signature.hash === expected.hash && expected.globals.every((name, i) =>
      (name === item.signature.globals[i] || allowed.has(name)) &&
      (!forward.has(name) || forward.get(name) === item.signature.globals[i]) &&
      (!reverse.has(item.signature.globals[i]) || reverse.get(item.signature.globals[i]) === name)));
    if (candidates.length !== 1) return null;
    const candidate = candidates[0];
    expected.globals.forEach((name, i) => { forward.set(name, candidate.signature.globals[i]); reverse.set(candidate.signature.globals[i], name); });
    matched[role] = candidate.node;
  }
  return { matched, bindings: Object.fromEntries(forward) };
}

module.exports = { fingerprint, matchProfile };
