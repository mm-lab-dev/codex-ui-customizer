"use strict";

const adapters = Object.freeze([
  require("./generations/generation-1"),
  require("./generations/generation-2"),
  require("./generations/generation-3"),
  require("./generations/generation-4"),
  require("./generations/generation-5"),
]);
const ranges = require("./generation-ranges.json");

function versionParts(value) {
  if (typeof value !== "string" || value.trim() !== value || !/^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)$/.test(value))
    throw Error(`Unsupported Codex version: ${String(value)}. Expected a numeric three-part version.`);
  const parts = value.split(".").map(Number);
  if (parts.some(part => !Number.isSafeInteger(part))) throw Error("Unsupported Codex version: component exceeds safe integer range.");
  return parts;
}

function compareVersions(left, right) {
  const a = versionParts(left), b = versionParts(right);
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] < b[i] ? -1 : 1;
  return 0;
}

function validateRanges(table, registry = adapters) {
  for (let i = 0; i < table.length; i++) {
    const range = table[i];
    versionParts(range.min);
    if (range.maxExclusive !== null && compareVersions(range.min, range.maxExclusive) >= 0)
      throw Error("Unsupported history generation configuration: empty or reversed version range.");
    if (registry.filter(adapter => adapter.id === range.adapter).length !== 1)
      throw Error(`Unsupported history generation configuration: unknown or duplicate adapter ${range.adapter}.`);
    for (const previous of table.slice(0, i)) {
      if ((range.maxExclusive === null || compareVersions(previous.min, range.maxExclusive) < 0) &&
          (previous.maxExclusive === null || compareVersions(range.min, previous.maxExclusive) < 0))
        throw Error("Unsupported history generation configuration: overlapping version ranges.");
    }
  }
  const ordered = [...table].sort((left, right) => compareVersions(left.min, right.min));
  for (const [index, range] of ordered.entries()) {
    if (range.adapter !== `generation-${index + 1}`)
      throw Error("Unsupported history generation configuration: version ranges must use consecutive generation numbers in chronological order.");
  }
}

function selectGeneration(version, table = ranges, registry = adapters) {
  versionParts(version);
  validateRanges(table, registry);
  let match = table.find(range => compareVersions(version, range.min) >= 0 &&
    (range.maxExclusive === null || compareVersions(version, range.maxExclusive) < 0));
  // Unregistered newer releases use the latest generation, even if the last
  // registered range has an explicit upper bound. Historical gaps stay closed.
  if (!match && table.length) {
    const latest = table.reduce((left, right) => compareVersions(left.min, right.min) > 0 ? left : right);
    if (latest.maxExclusive !== null && compareVersions(version, latest.maxExclusive) >= 0) match = latest;
  }
  if (!match) throw Error(`Unsupported history generation: no adapter version range for Codex ${version}.`);
  return registry.find(adapter => adapter.id === match.adapter);
}

// Each version range has its own consecutive generation number.
// Runtime selection uses version ranges only. A failed structural check never
// redirects the operation to a different generation.
function selectHistoryAdapter(context, registry = adapters, table = ranges) {
  const adapter = selectGeneration(context.version, table, registry);
  const selection = adapter.probe(context);
  if (!selection) throw Error(`Unsupported history generation: Codex ${context.version} selects ${adapter.id}, but its structure does not match.`);
  return { adapter, selection };
}

module.exports = { adapters, ranges, compareVersions, validateRanges, selectGeneration, selectHistoryAdapter };
