"use strict";

const contracts = require("./rspack/contracts");

// Public entry retained for callers. Discovery, graph validation and generation
// have separate contracts; no build-specific module names live here.
const fs = require("node:fs/promises");
const { createHash } = require("node:crypto");
const { walkStartupChunks } = require("../../../webview/rspack-modules");
const { resolveGraph, anchors } = require("./rspack/resolve");
const { inventory } = require("../../../webview/rspack-graph");
const profiles = require("./rspack/profiles.json");
const { transformRspackHistory } = require("./rspack/history-generation");
const verifiedGraphs = new Map();

async function discoverRspackHistoryFiles(layout, { dependencies = true, readOriginal } = {}) {
  const chunks = [], definitions = new Map();
  const inspect = chunk => {
    // A lightweight index is only a search accelerator. AST parsing later
    // proves that every referenced ID is a real top-level module factory.
    for (const match of chunk.source.matchAll(/(?:^|[,{])\s*(?:([\w$]+)|["']([^"']+)["'])\s*\(\s*[\w$]+\s*,\s*[\w$]+\s*,\s*[\w$]+\s*\)\s*\{/g)) {
      const id = match[1] ?? match[2];
      if (!definitions.has(id)) definitions.set(id, new Set());
      definitions.get(id).add(chunk.file);
    }
    if (Object.values(anchors).some(values => values.every(value => chunk.source.includes(value)))) chunks.push(chunk);
  };
  (layout.entries ?? [layout.entry]).forEach(inspect);
  await walkStartupChunks(layout, Infinity, inspect);
  const history = chunks.filter(chunk => anchors.history.every(anchor => chunk.source.includes(anchor))).map(chunk => chunk.file);
  if (!history.length) throw Error("Unsupported IDE Rspack: no reachable history copies.");
  if (!dependencies) return { history: [...new Set(history)], moduleFiles: [] };
  // On a fresh host the installed header already calls our wrappers. Derive
  // native edges from the same verified originals used by snapshot validation.
  for (const chunk of chunks) {
    if (readOriginal && history.includes(chunk.file) && chunk.source.includes("__cucRspack"))
      chunk.source = await readOriginal(chunk.file);
  }
  const graph = inventory(chunks), files = new Set(chunks.map(chunk => chunk.file));
  for (const [role, values] of Object.entries(anchors)) {
    if (role === "workspace") continue; // Its scope is already reached from query.
    for (const record of graph.candidates(values)) {
      const description = graph.describe(record, contracts[role]);
      for (const profile of profiles) {
        for (const slot of Object.keys(profile.roles[role].links)) {
          for (const file of definitions.get(description.imports[slot]) ?? []) files.add(file);
        }
      }
    }
  }
  // Discovery does not authorize generation. Original backups can restore a
  // patch even after native dependencies become unsupported.
  return { history: [...new Set(history)], moduleFiles: [...files] };
}

async function verifyRspackHistoryModules(target, options = {}) {
  const files = target.moduleFiles ?? [...new Set([target.query, target.router, target.workspace, target.scope, target.routes].filter(Boolean))];
  const originals = new Map((options.originals ?? []).map(entry => [entry.file, entry.source]));
  const chunks = await Promise.all(files.map(async file => ({ file, source: originals.get(file) ?? await fs.readFile(file, "utf8") })));
  const digest = createHash("sha256");
  digest.update(String(Boolean((options.directoryFilter ?? true) || options.startupChat)));
  for (const chunk of chunks) { digest.update(chunk.file); digest.update("\0"); digest.update(chunk.source); digest.update("\0"); }
  const key = digest.digest("hex");
  if (verifiedGraphs.has(key)) return verifiedGraphs.get(key);
  const result = resolveGraph(chunks, options);
  if (verifiedGraphs.size >= 16) verifiedGraphs.delete(verifiedGraphs.keys().next().value);
  verifiedGraphs.set(key, result);
  return result;
}

module.exports = { discoverRspackHistoryFiles, transformRspackHistory, verifyRspackHistoryModules };
