"use strict";

const { factories, parse } = require("./rspack-modules");
const { fingerprint } = require("../compatibility/structural-match");
const { analyzeBindings } = require("../compatibility/binding-scopes");
const { visit } = require("../compatibility/visit");

const keyOf = node => node?.name ?? node?.value;
const reference = (parent, key) => !(
  (parent?.type === "MemberExpression" && key === "property" ||
   ["Property", "MethodDefinition", "PropertyDefinition"].includes(parent?.type) && key === "key") && !parent.computed ||
  parent?.type === "MetaProperty" || parent?.type === "LabeledStatement" ||
  ["BreakStatement", "ContinueStatement"].includes(parent?.type) && key === "label");

// Only loader calls and export declarations bound to the factory parameters
// are bundler syntax. Same-spelled names in nested scopes are ordinary code.
function describeFactory(node, project) {
  if (node.params?.length !== 3 || node.params.some(parameter => parameter.type !== "Identifier"))
    throw Error("Unsupported Rspack factory parameters.");
  const bindings = analyzeBindings({ type: "Program", body: [node] });
  const loader = bindings.resolve(node.params[2]), output = bindings.resolve(node.params[1]);
  const imports = [], calls = new Map(), exports = [], exportKeys = new Set(), exportedFunctions = new Map();
  const importedBindings = new Map();
  const dependency = id => {
    let index = imports.indexOf(id);
    if (index < 0) { index = imports.length; imports.push(id); }
    return index;
  };
  visit(node, item => {
    if (item.type !== "CallExpression") return;
    if (item.callee.type === "Identifier" && bindings.resolve(item.callee) === loader &&
        item.arguments.length === 1 && typeof item.arguments[0].value === "string") {
      calls.set(item.arguments[0], dependency(item.arguments[0].value));
    }
    if (item.callee.type !== "MemberExpression" || item.callee.computed || item.callee.property.name !== "d" ||
        bindings.resolve(item.callee.object) !== loader || item.arguments[0]?.type !== "Identifier" ||
        bindings.resolve(item.arguments[0]) !== output) return;
    for (const object of item.arguments.slice(1)) {
      if (object.type !== "ObjectExpression") throw Error("Unsupported Rspack export declaration.");
      for (const property of object.properties) {
        const key = keyOf(property.key);
        if (property.type !== "Property" || property.computed || typeof key !== "string" || exports.includes(key))
          throw Error("Unsupported Rspack ambiguous exports.");
        exports.push(key); exportKeys.add(property.key);
        const getter = property.value;
        const returned = getter?.type === "ArrowFunctionExpression" && getter.body.type === "Identifier" ? getter.body
          : getter?.body?.body?.find(statement => statement.type === "ReturnStatement")?.argument;
        const definitions = returned?.type === "Identifier" ? bindings.resolve(returned)?.definitions : null;
        if (definitions?.length === 1 && definitions[0].type === "FunctionDeclaration") exportedFunctions.set(key, definitions[0]);
      }
    }
  });
  if (project) return describeFactory(project(node, bindings, exportKeys, reference));
  const namespaces = new Map();
  for (const statement of node.body.body) {
    if (statement.type !== "VariableDeclaration") continue;
    for (const item of statement.declarations) {
      if (item.id.type === "Identifier" && item.init?.type === "CallExpression" &&
          item.init.callee.type === "Identifier" && bindings.resolve(item.init.callee) === loader && calls.has(item.init.arguments[0])) {
        const binding = bindings.resolve(item.id), index = calls.get(item.init.arguments[0]);
        importedBindings.set(binding, index);
        namespaces.set(item, { binding, kind: statement.kind });
      }
    }
  }
  // Dependency identities follow their consumers, not the order in which the
  // bundler declared namespace aliases. All non-namespace statements stay in
  // order and remain part of the structural fingerprint.
  const dependencyOrder = new Map(), namespaceOrder = new Map();
  const encounter = index => { if (!dependencyOrder.has(index)) dependencyOrder.set(index, dependencyOrder.size); };
  function scan(item, parent, key) {
    if (!item || typeof item !== "object" || namespaces.has(item)) return;
    if (calls.has(item)) encounter(calls.get(item));
    if (item.type === "Identifier" && reference(parent, key)) {
      const binding = bindings.resolve(item);
      if (importedBindings.has(binding)) {
        encounter(importedBindings.get(binding));
        if (!namespaceOrder.has(binding)) namespaceOrder.set(binding, namespaceOrder.size);
      }
    }
    for (const [field, value] of Object.entries(item)) {
      if (Array.isArray(value)) value.forEach(child => scan(child, item, field));
      else if (value?.type) scan(value, item, field);
    }
  }
  scan(node);
  for (const { binding } of namespaces.values()) {
    encounter(importedBindings.get(binding));
    if (!namespaceOrder.has(binding)) namespaceOrder.set(binding, namespaceOrder.size);
  }
  imports.forEach((_, index) => encounter(index));
  const orderedImports = Array(imports.length);
  for (const [index, canonical] of dependencyOrder) orderedImports[canonical] = imports[index];
  for (const [literal, index] of calls) calls.set(literal, dependencyOrder.get(index));
  for (const [binding, index] of importedBindings) importedBindings.set(binding, dependencyOrder.get(index));
  return { node, imports: orderedImports, exports, calls, exportKeys, exportedFunctions, importedBindings, bindings, namespaces, namespaceOrder };
}

// Normalize bundler-owned names only. Public data fields, operators, literals,
// ambient APIs and imports from unreviewed producers retain their meaning.
function moduleSignature(description, links = {}, supplierExports = () => []) {
  const { node, imports, exports, calls, exportKeys, importedBindings, bindings, namespaces, namespaceOrder } = description;
  const omitted = Symbol("namespace declaration");
  const namespaceName = binding => `@namespace:${namespaceOrder.get(binding)}`;
  function copy(value, parent, key) {
    if (Array.isArray(value)) return value.map(child => copy(child, parent, key)).filter(child => child !== omitted);
    if (!value || typeof value !== "object") return value;
    if (namespaces.has(value)) return omitted;
    if (calls.has(value)) return { type: "Literal", value: `@dependency:${calls.get(value)}` };
    if (exportKeys.has(value)) return { type: "Identifier", name: `@export:${exports.indexOf(keyOf(value))}` };
    if (value.type === "Identifier" && reference(parent, key)) {
      const binding = bindings.resolve(value);
      if (namespaceOrder.has(binding)) return { type: "Identifier", name: namespaceName(binding) };
    }
    const result = Object.fromEntries(Object.entries(value).map(([field, child]) => [field, copy(child, value, field)]));
    if (value.type === "VariableDeclaration" && !result.declarations.length) return omitted;
    if (value.type === "MemberExpression" && !value.computed && value.object.type === "Identifier") {
      const index = importedBindings.get(bindings.resolve(value.object));
      if (Object.hasOwn(links, index)) {
        const slot = supplierExports(imports[index]).indexOf(keyOf(value.property));
        if (slot < 0) throw Error("Unsupported Rspack dependency export.");
        result.property = { type: "Identifier", name: `@export:${slot}` };
      }
    }
    return result;
  }
  const canonical = copy(node);
  canonical.body.body.unshift(...[...namespaces].sort((left, right) => namespaceOrder.get(left[1].binding) - namespaceOrder.get(right[1].binding))
    .map(([declaration, { binding, kind }]) => ({ type: "VariableDeclaration", kind, declarations: [{ type: "VariableDeclarator",
      id: { type: "Identifier", name: namespaceName(binding) }, init: copy(declaration.init) }] })));
  return fingerprint(canonical).hash;
}

function inventory(chunks) {
  const parsed = new Map();
  function read(chunk) {
    if (!parsed.has(chunk.file)) parsed.set(chunk.file, factories(parse(chunk.source)).map(property => ({
      id: keyOf(property.key), file: chunk.file, source: chunk.source, node: property.value,
    })));
    return parsed.get(chunk.file);
  }
  const descriptions = new WeakMap();
  function describe(record, project) {
    if (!descriptions.has(record)) descriptions.set(record, new Map());
    const cache = descriptions.get(record);
    if (!cache.has(project)) cache.set(project, describeFactory(record.node, project));
    return cache.get(project);
  }
  const lookup = new Map();
  function get(id) {
    if (!lookup.has(id)) {
      const escaped = String(id).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const declaration = new RegExp(`(?:(?:^|[^\\w$])${escaped}\\s*\\(|["']${escaped}["']\\s*[:(]|(?:^|[^\\w$])${escaped}\\s*:)`);
      const records = chunks.filter(chunk => declaration.test(chunk.source)).flatMap(read).filter(record => record.id === id);
      if (!records.length) throw Error(`Unsupported Rspack dependency module: ${id}.`);
      const hashes = new Set(records.map(record => fingerprint(record.node).hash));
      if (hashes.size !== 1) throw Error(`Unsupported Rspack conflicting module definitions: ${id}.`);
      lookup.set(id, records);
    }
    return lookup.get(id);
  }
  return {
    describe, get,
    candidates: anchors => chunks.filter(chunk => anchors.every(anchor => chunk.source.includes(anchor))).flatMap(read)
      .filter(record => anchors.every(anchor => record.source.slice(record.node.start, record.node.end).includes(anchor))),
    exports: id => describe(get(id)[0]).exports,
  };
}

module.exports = { describeFactory, moduleSignature, inventory };
