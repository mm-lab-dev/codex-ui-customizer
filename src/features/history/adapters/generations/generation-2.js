"use strict";

const implementation = require("../implementations/native-header");
module.exports = { id: "generation-2", probe: implementation.probe, snapshot: implementation.snapshot };
