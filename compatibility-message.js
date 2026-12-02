"use strict";

function unsupportedStructureMessage(feature, version, details) {
  return `Cannot apply ${feature}: the internal structure of Codex ${version || "unknown"} is not currently supported. Check for updates to Codex Customizer and Codex, then run Apply again. If both are up to date, report this compatibility issue. Details: ${details}`;
}

module.exports = { unsupportedStructureMessage };
