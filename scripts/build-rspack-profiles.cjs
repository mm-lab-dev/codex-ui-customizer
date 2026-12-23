"use strict";

const contracts = require("../src/features/history/adapters/rspack/contracts");

// Regenerate only after reviewing native fixture changes. Runtime metadata
// contains signatures and reference edges, never executable Codex code.
const fs = require("node:fs");
const path = require("node:path");
const { parse, factories } = require("../src/webview/rspack-modules");
const { describeFactory, moduleSignature } = require("../src/webview/rspack-graph");
const root = path.resolve(__dirname, "..");
const variants = [
  { version: "26.1201.41126", id: "query-result", scope: "Q840", react: "zd8w", jsx: "ABep", router: "Ywss", row: "fDEB", atom: "Ul", projects: "Gv", location: "zy", match: "RQ", navigate: "Zp", snapshot: false },
  { version: "26.1204.51411", id: "atom-snapshot-v1", scope: "xIlt", react: "zd8w", jsx: "ABep", router: "Ywss", row: "QnqF", atom: "Ul", projects: "Gv", location: "zy", match: "RQ", navigate: "Zp", snapshot: true },
  { version: "26.1212.32238", id: "atom-snapshot-v2", scope: "fo2r", react: "AVZA", jsx: "YTz9", router: "eBxJ", row: "QnqF", atom: "y", projects: "G", location: "YW", match: "Sq", navigate: "Ic", snapshot: true },
  { version: "26.1215.22330", id: "atom-snapshot-v3", history: "njNY", scope: "fo2r", react: "PsLZ", jsx: "Kkz8", router: "tUnq", row: "QnqF", atom: "y", projects: "G", location: "YW", match: "Sq", navigate: "Ic", snapshot: true },
];
const profiles = variants.map(variant => {
  const fixture = require(path.join(root, `test/fixtures/codex-rspack-${variant.version}.json`));
  const ids = { history: variant.history ?? "WjL2", workspace: "ndjw", router: variant.router, query: "u0fC", scope: variant.scope, routes: "ad0f" };
  const descriptions = Object.fromEntries(Object.entries(ids).map(([role, id]) =>
    [role, describeFactory(factories(parse(`export const __webpack_modules__={${fixture.modules[id]}}`))[0].value, contracts[role])]));
  const byId = new Map(Object.entries(ids).map(([role, id]) => [id, role]));
  const roles = Object.fromEntries(Object.entries(descriptions).map(([role, description]) => {
    const links = Object.fromEntries(description.imports.flatMap((id, index) => byId.has(id) ? [[index, byId.get(id)]] : []));
    return [role, { imports: description.imports, exports: description.exports, links,
      signature: moduleSignature(description, links, id => descriptions[byId.get(id)].exports) }];
  }));
  const importSlot = id => descriptions.history.imports.indexOf(id);
  const exportSlot = (role, name) => {
    const slot = descriptions[role].exports.indexOf(name);
    if (slot < 0) throw Error(`Missing reviewed export ${role}/${name}`);
    return slot;
  };
  return { id: variant.id, reviewedVersion: variant.version, snapshot: variant.snapshot, roles, standaloneWorkspaceId: ids.workspace,
    bindings: { react: importSlot(variant.react), jsx: importSlot(variant.jsx), nativeRow: importSlot(variant.row) },
    exports: { header: exportSlot("history", "Header"), atom: exportSlot("scope", variant.atom), projects: exportSlot("workspace", variant.projects),
      location: exportSlot("router", variant.location), match: exportSlot("router", variant.match), navigate: exportSlot("router", variant.navigate),
      conversations: exportSlot("query", "H"), isHome: exportSlot("routes", "n") } };
});
fs.writeFileSync(path.join(root, "src/features/history/adapters/rspack/profiles.json"), JSON.stringify(profiles, null, 2) + "\n");
console.log(`Built ${profiles.length} reviewed Rspack profiles for generation-5.`);
