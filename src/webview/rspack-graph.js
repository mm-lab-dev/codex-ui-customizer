"use strict";

const { factories, parse } = require("./rspack-modules");
const { fingerprint } = require("../compatibility/structural-match");
const { analyzeBindings } = require("../compatibility/binding-scopes");
const { visit } = require("../compatibility/visit");

const keyOf = node => node?.name ?? node?.value;

// Only loader calls and export declarations bound to the factory parameters
// are bundler syntax. Same-spelled names in nested scopes are ordinary code.
function describeFactory(node) {
  if (node.params?.length !== 3 || node.params.some(parameter => parameter.type !== "Identifier"))
    throw Error("Unsupported Rspack factory parameters.");
  const bindings = analyzeBindings({ type: "Program", body: [node] });
  const loader = bindings.resolve(node.params[2]), output = bindings.resolve(node.params[1]);
  const imports = [], calls = new Map(), exports = [], exportKeys = new Set();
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
      }
    }
  });
  visit(node, item => {
    if (item.type === "VariableDeclarator" && item.id.type === "Identifier" &&
        item.init?.type === "CallExpression" && calls.has(item.init.arguments[0]))
      importedBindings.set(bindings.resolve(item.id), calls.get(item.init.arguments[0]));
  });
  return { node, imports, exports, calls, exportKeys, importedBindings, bindings };
}

// Normalize bundler-owned names only. Public data fields, operators, literals,
// ambient APIs and imports from unreviewed producers retain their meaning.
function moduleSignature(description, links = {}, supplierExports = () => []) {
  const { node, imports, exports, calls, exportKeys, importedBindings, bindings } = description;
  function copy(value) {
    if (Array.isArray(value)) return value.map(copy);
    if (!value || typeof value !== "object") return value;
    if (calls.has(value)) return { type: "Literal", value: `@dependency:${calls.get(value)}` };
    if (exportKeys.has(value)) return { type: "Identifier", name: `@export:${exports.indexOf(keyOf(value))}` };
    const result = Object.fromEntries(Object.entries(value).map(([key, child]) => [key, copy(child)]));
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
  return fingerprint(copy(node)).hash;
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
  function describe(record) {
    if (!descriptions.has(record)) descriptions.set(record, describeFactory(record.node));
    return descriptions.get(record);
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
