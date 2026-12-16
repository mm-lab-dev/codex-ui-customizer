"use strict";
const { discoverHistoricalHeader } = require("../startup-chat-structure");
const { startupSnapshot } = require("./esm-startup");
module.exports = { id: "esm-history-popup-v1",
 probe: ({ target, source }) => target.rspack || source.includes("cloudtasksQuery") ? null : discoverHistoricalHeader(source, target.catalogPath),
 snapshot({ target, source, options, selection }) { return startupSnapshot.call(this, target, { source, adapter: selection,
   history: options.directoryFilter || options.pins, startup: options.startupChat, directoryFilter: options.directoryFilter, pins: options.pins }); } };
