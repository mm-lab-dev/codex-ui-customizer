"use strict";

const contracts = require("./contracts");

const { inventory, moduleSignature, describeFactory } = require("../../../../webview/rspack-graph");
const { factories, parse } = require("../../../../webview/rspack-modules");
const profiles = require("./profiles.json");

const anchors = {
  history: ["localConversations", "mergedTasks", "open-recent-tasks-menu"],
  query: ["recent-conversations-meta", "refreshRecentConversations"],
  router: ["useNavigate() may be used only", "useMatch() may be used only"],
  workspace: ["LOCAL_PROJECTS", "rootPaths"],
};
const unsupported = role => Error(`Unsupported IDE Rspack ${role} module structure.`);

function signature(description, role, profile, exportsFor) {
  const expected = profile.roles[role];
  return moduleSignature(description, expected.links, id => {
    try { return exportsFor(id); }
    catch {
      // Identification can precede dependency validation. A missing supplier
      // is rejected separately, never used to authorize a generated patch.
      const index = description.imports.indexOf(id);
      return profile.roles[expected.links[index]].exports;
    }
  });
}

function resolveGraph(chunks, { directoryFilter = true, startupChat = false } = {}) {
  const graph = inventory(chunks);
  const histories = graph.candidates(anchors.history);
  if (!histories.length || new Set(histories.map(record => record.id)).size !== 1)
    throw Error("Unsupported IDE Rspack: ambiguous history modules.");
  const history = histories[0], historyDescription = graph.describe(history, contracts.history);
  graph.get(history.id);
  const referenced = (profile, role) => historyDescription.imports[
    Object.entries(profile.roles.history.links).find(([, value]) => value === role)?.[0]];
  const queries = graph.candidates(anchors.query);
  const options = [];
  let reviewedHistory = false;
  for (const profile of profiles) {
    try {
      if (signature(historyDescription, "history", profile, graph.exports) !== profile.roles.history.signature) continue;
      reviewedHistory = true;
    } catch { continue; }
    const matches = queries.filter(record => {
      if (record.id !== referenced(profile, "query")) return false;
      try { return signature(graph.describe(record), "query", profile, graph.exports) === profile.roles.query.signature; }
      catch { return false; }
    });
    const ids = new Set(matches.map(record => record.id));
    if (ids.size > 1) throw Error("Unsupported IDE Rspack: ambiguous query modules.");
    if (matches.length) options.push({ profile, query: matches[0] });
  }
  if (options.length !== 1) throw unsupported(reviewedHistory ? "query" : "history");
  const { profile, query } = options[0];
  graph.get(query.id);
  const modules = { query };
  const one = (role, requiredId) => {
    const candidates = graph.candidates(anchors[role]).filter(record => {
      if (requiredId && record.id !== requiredId) return false;
      try { return signature(graph.describe(record, contracts[role]), role, profile, graph.exports) === profile.roles[role].signature; }
      catch { return false; }
    });
    const ids = new Set(candidates.map(record => record.id));
    if (ids.size !== 1) throw ids.size ? Error(`Unsupported IDE Rspack: ambiguous ${role} modules.`) : unsupported(role);
    graph.get(candidates[0].id); // Reject conflicting copies of one ID too.
    return candidates[0];
  };
  modules.router = one("router", referenced(profile, "router"));
  if (directoryFilter || startupChat) modules.workspace = one("workspace");
  modules.history = history;
  // Module identity follows real import edges, not a build-specific ID table.
  for (const [consumer, role] of [["query", "scope"], ["history", "routes"]]) {
    const index = Object.entries(profile.roles[consumer].links).find(([, value]) => value === role)?.[0];
    const id = graph.describe(modules[consumer], contracts[consumer]).imports[index];
    try { modules[role] = graph.get(id)[0]; } catch { throw unsupported(role); }
  }
  // Validate both role edges and the bijection of shared opaque dependencies.
  // Swapping a dependency or mixing builds must not become an innocent rename.
  const forward = new Map(), reverse = new Map();
  for (const [role, record] of Object.entries(modules)) {
    const description = graph.describe(record, contracts[role]), expected = profile.roles[role];
    if (role !== "history" && signature(description, role, profile, graph.exports) !== expected.signature) throw unsupported(role);
    for (const [index, dependencyRole] of Object.entries(expected.links)) {
      if (modules[dependencyRole] && description.imports[index] !== modules[dependencyRole].id) throw unsupported(`${role} dependency`);
    }
    for (let i = 0; i < expected.imports.length; i++) {
      const before = expected.imports[i], after = description.imports[i];
      if (after == null || forward.has(before) && forward.get(before) !== after || reverse.has(after) && reverse.get(after) !== before)
        throw unsupported(`${role} dependency`);
      forward.set(before, after); reverse.set(after, before);
    }
  }
  return { profile, modules: Object.fromEntries(Object.entries(modules).map(([role, record]) =>
    [role, { id: record.id, file: record.file, exports: graph.describe(record, contracts[role]).exports }])),
    history: [...new Set(histories.map(record => record.file))] };
}

// Standalone transforms (fixtures/browser harness) can use reviewed export
// names. Production transforms receive a resolution from the actual graph.
function resolveHistory(source, resolution) {
  const ast = parse(source);
  const candidates = [];
  for (const property of factories(ast)) {
    if (!anchors.history.every(anchor => source.slice(property.value.start, property.value.end).includes(anchor))) continue;
    const description = describeFactory(property.value, contracts.history);
    for (const profile of resolution ? [resolution.profile] : profiles) {
      const exportsFor = id => {
        if (resolution) {
          const module = Object.values(resolution.modules).find(module => module.id === id);
          if (!module) throw unsupported("history dependency");
          return module.exports;
        }
        const index = description.imports.indexOf(id);
        return profile.roles[profile.roles.history.links[index]].exports;
      };
      try {
        if (signature(description, "history", profile, exportsFor) === profile.roles.history.signature)
          candidates.push({ ast, factory: property.value, description, profile, exportsFor });
      } catch (error) { if (!/Unsupported/.test(error.message)) throw error; }
    }
  }
  const selected = !resolution && candidates.length > 1
    ? candidates.filter(candidate => JSON.stringify(candidate.description.imports) === JSON.stringify(candidate.profile.roles.history.imports))
    : candidates;
  if (selected.length !== 1) throw unsupported("history");
  return selected[0];
}

function exportedHeader(description, slot) {
  if (slot != null) return description.exportedFunctions.get(description.exports[slot]);
  const candidates = [...new Set(description.exportedFunctions.values())];
  return candidates.length === 1 ? candidates[0] : undefined;
}

module.exports = { resolveGraph, resolveHistory, exportedHeader, anchors };
