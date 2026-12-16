"use strict";

const fs = require("node:fs/promises");
const acorn = require("acorn");
const { localFile } = require("./webview-layout");
const { visit } = require("../compatibility/visit");

const parse = source => acorn.parse(source, { ecmaVersion: "latest", sourceType: "module" });
const unsupported = reason => Error(`Unsupported IDE Rspack structure: ${reason}.`);

function factories(ast) {
  return ast.body.flatMap(node => (node.declaration ?? node).declarations ?? [])
    .filter(node => node.id.name === "__webpack_modules__" && node.init?.type === "ObjectExpression")
    .flatMap(node => node.init.properties);
}

function findChunkLoader(ast) {
  const candidates = [];
  visit(ast, node => {
    if (node.type !== "AssignmentExpression" || node.operator !== "=" || node.left.property?.name !== "u" ||
        node.left.object?.type !== "Identifier" || node.left.computed) return;
    const { params, body } = node.right;
    if (node.right.type !== "ArrowFunctionExpression" || params.length !== 1 || params[0].type !== "Identifier" ||
        body.type !== "TemplateLiteral" || body.quasis.map(part => part.value.cooked).join("|") !== "assets/async/|.|.js") return;
    const [id, lookup] = body.expressions;
    if (id.name !== params[0].name || lookup.type !== "MemberExpression" || !lookup.computed ||
        lookup.property.name !== id.name || lookup.object.type !== "ObjectExpression") return;
    const table = new Map();
    for (const property of lookup.object.properties) {
      const key = String(property.key?.value), value = property.value?.value;
      if (!/^\d+$/.test(key) || typeof value !== "string" || !/^[\w-]+$/.test(value) || table.has(key)) return;
      table.set(key, `./assets/async/${key}.${value}.js`);
    }
    if (table.size) candidates.push({ binding: node.left.object.name, table });
  });
  if (candidates.length !== 1) throw unsupported("expected one asynchronous chunk table");
  return candidates[0];
}

function startupFactory(ast, binding) {
  const starts = new Set();
  visit(ast, node => {
    if (node.type !== "CallExpression" || node.callee.object?.name !== binding || node.callee.property?.name !== "O" ||
        node.arguments[1]?.type !== "ArrayExpression") return;
    const callback = node.arguments[2];
    if (callback?.type !== "ArrowFunctionExpression") return;
    const call = callback.body.type === "AssignmentExpression" ? callback.body.right : callback.body;
    if (call.type === "CallExpression" && call.callee.name === binding && typeof call.arguments[0]?.value === "string") starts.add(call.arguments[0].value);
  });
  const candidates = ast.body.flatMap(node => node.declarations ?? []).filter(node => node.init?.type === "ObjectExpression")
    .flatMap(node => node.init.properties).filter(node => starts.has(node.key?.name ?? node.key?.value));
  if (starts.size !== 1 || candidates.length !== 1) throw unsupported("expected one startup module");
  return candidates[0];
}

// In these generated chunks, numeric load commands point into the verified
// chunk table. Their numbers are supplied by the build, never fixed paths.
function asyncReferences(source) {
  return [...source.matchAll(/\b[\w$]+\.e\(\s*(\d+|"\d+"|'\d+')\s*\)/g)].map(match => match[1].replace(/["']/g, ""));
}

async function walkStartupChunks(layout, levels, inspectChunk, { maxChunks = 12000, maxBytes = 768 * 1024 * 1024 } = {}) {
  const { ast, source } = layout.entry;
  const { binding, table } = findChunkLoader(ast);
  let exposesRegistry = false;
  visit(ast, node => {
    if (node.type === "AssignmentExpression" && node.operator === "=" && node.left.type === "MemberExpression" &&
        node.left.object.name === binding && node.left.property.name === "m" && node.right.type === "Identifier") exposesRegistry = true;
  });
  if (!exposesRegistry) throw unsupported("module registry is unavailable");
  const startup = startupFactory(ast, binding);
  let frontier = asyncReferences(source.slice(startup.start, startup.end));
  const visited = new Set();
  let bytes = 0;
  for (let depth = 0; depth < levels && frontier.length; depth++) {
    const next = [];
    const references = [...new Set(frontier)].filter(id => table.has(id) && !visited.has(id));
    for (let offset = 0; offset < references.length; offset += 32) {
      const batch = await Promise.all(references.slice(offset, offset + 32).map(async id => {
        visited.add(id);
        if (visited.size > maxChunks) throw unsupported("startup graph exceeds the chunk limit");
        const file = await localFile(layout.root, table.get(id));
        const source = await fs.readFile(file, "utf8");
        bytes += Buffer.byteLength(source);
        if (bytes > maxBytes) throw unsupported("startup graph exceeds the byte limit");
        return { file, source };
      }));
      for (const { file, source } of batch) {
        next.push(...asyncReferences(source));
        inspectChunk({ file, source });
      }
    }
    frontier = next;
  }
}

module.exports = { parse, factories, walkStartupChunks };
