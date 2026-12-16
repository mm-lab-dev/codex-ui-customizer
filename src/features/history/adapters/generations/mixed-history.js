"use strict";
const { createHash } = require("node:crypto");
const { discoverMixedHistory, mixedProjects, validateMixedModule } = require("../mixed-history-structure");
const { transformStartupHeader } = require("../directory-filter-header");
const { transformHistoricalHistory } = require("../historical-history-header");
const digest = value => createHash("sha256").update(value).digest("hex");
async function mixedHistorySnapshot(target, source, layout, directoryFilter, startup, pins = directoryFilter) {
  const history = directoryFilter || pins;
  const modules = new Map();
  const load = ref => {
    if (!modules.has(ref)) modules.set(ref, this.readStartupModule(target, ref));
    return modules.get(ref);
  };
  const dependencies = directoryFilter || startup ? [load(target.catalogPath), load(layout.scopeFile)] : [];
  if (startup) dependencies.push(load(layout.routerFile), load(layout.queryFile));
  const [catalog, scope, router, query] = await Promise.all(dependencies);
  if (directoryFilter || startup) validateMixedModule(scope, layout, "scope");
  const projects = directoryFilter || startup ? mixedProjects(catalog, layout) : undefined;
  if (startup) {
    validateMixedModule(router, layout, "router");
    validateMixedModule(query, layout, "query");
  }
  const adapter = {
    main: { source: { value: target.catalogPath } }, react: { source: { value: layout.routerFile } },
    exports: { projects }, query: layout.query, itemsId: layout.itemsId,
    bindings: { Zt: layout.header, Pt: layout.items, c: layout.react, y: layout.jsxImport, d: layout.location, g: layout.useProjects },
  };
  const revision = `25-mixed-history-${directoryFilter}-${pins}-${startup}-${digest(JSON.stringify([projects, layout.navigation])).slice(0, 16)}`;
  return this.snapshotFile({ ...target, revision, historyPopup: history }, original => {
    if (original !== source) throw Error("Mixed history original changed before generation.");
    const patched = startup ? transformStartupHeader(original, adapter, layout.navigation) : original;
    return history ? transformHistoricalHistory(patched, target.catalogPath, projects, layout, { directoryFilter, pins }) : patched;
  }, true, revision);
}
module.exports = { id: "esm-mixed-history-v1",
 probe: ({ target, source, options }) => target.rspack ? null : discoverMixedHistory(source, Boolean(target.splitHistory), options.startupChat),
 snapshot({ target, source, options, selection }) { return mixedHistorySnapshot.call(this, target, source, selection, options.directoryFilter, options.startupChat, options.pins); } };
