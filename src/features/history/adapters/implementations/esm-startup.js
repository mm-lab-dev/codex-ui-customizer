"use strict";
const { createHash } = require("node:crypto");
const { discoverStartupHeader, discoverStartupProjects, validateHistoricalStartupModule } = require("../startup-chat-structure");
const { discoverNavigation } = require("../directory-filter-structure");
const { transformStartupHeader } = require("../directory-filter-header");
const { transformHistoricalHistory } = require("../historical-history-header");
const digest = value => createHash("sha256").update(value).digest("hex");
async function startupSnapshot(target, { source, adapter, history = false, startup = true, directoryFilter = history, pins = history } = {}) {
  source ??= await this.readOriginal(target);
  if (source.includes("codex-ui-customizer:directory-filter")) throw Error("Unrecognized startup-chat header patch.");
  adapter ??= discoverStartupHeader(source, target.catalogPath);
  const projects = directoryFilter || startup ? discoverStartupProjects(await this.readStartupModule(target, target.catalogPath), Boolean(adapter.historicalQuery)) : undefined;
  let navigation;
  if (adapter.historicalQuery) {
    if (startup) navigation = validateHistoricalStartupModule(await this.readStartupModule(target, adapter.react.source.value), "router");
    if (startup || history) validateHistoricalStartupModule(await this.readStartupModule(target, adapter.historicalQuery), "query");
  } else if (startup) navigation = discoverNavigation(await this.readStartupModule(target, adapter.react.source.value));
  const suffix = digest(JSON.stringify([projects, navigation])).slice(0, 16);
  const revision = history ? `25-history-popup-${directoryFilter}-${pins}-${startup}-${suffix}` : `18-startup-only-${suffix}`;
  return this.snapshotFile({ ...target, revision, historyPopup: history }, original => {
    if (original !== source) throw Error("Startup-chat original changed before generation.");
    const patched = startup ? transformStartupHeader(original, { ...adapter, exports: { projects } }, navigation) : original;
    return history ? transformHistoricalHistory(patched, target.catalogPath, projects, undefined, { directoryFilter, pins }) : patched;
  }, true, revision);
}
module.exports = { startupSnapshot };
