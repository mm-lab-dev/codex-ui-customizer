"use strict";

const implementation = require("../implementations/historical-popup");
module.exports = { id: "generation-3", probe: implementation.probe, snapshot: implementation.snapshot };
