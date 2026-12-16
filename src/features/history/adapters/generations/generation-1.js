"use strict";

const implementation = require("../implementations/mixed-history");
module.exports = { id: "generation-1", probe: implementation.probe, snapshot: implementation.snapshot };
