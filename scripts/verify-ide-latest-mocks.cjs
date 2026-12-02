"use strict";

// Adapt only the imported service mocks. The 26.1123 header functions under
// test remain byte-for-byte the reviewed native implementations.
const acorn = require("acorn");
let source = require("./verify-ide-modern-mocks.cjs");
const names = { r: "Xe", d: "W", k: "ze", ze: "c", rt: "oe", j: "De", S: "q", ut: "lt", lt: "ct", F: "we",
  nt: "ae", p: "$e", s: "et", N: "le", be: "a", me: "n", te: "ue", De: "R", Ze: "u", Je: "k", z: "xe",
  Ue: "P", Ye: "re", x: "Fe", je: "g", _: "Re", ye: "z", v: "Ve", l: "U", G: "Oe", W: "V", c: "He",
  I: "__unusedInit", Ke: "__unusedIcon", Te: "__unusedAction", Oe: "__unusedMenu", Le: "__unusedSettings", ie: "se", K: "fe", oe: "ge", re: "__unusedBack" };
const edits = [];
const tokens = [...acorn.tokenizer(source, { ecmaVersion: "latest" })];
for (const [index, token] of tokens.entries()) {
  const previous = tokens[index - 1]?.type.label, next = tokens[index + 1]?.type.label;
  const property = previous === "." || previous === "?." || next === ":" && ["{", ","].includes(previous);
  if (!property && token.type.label === "name" && names[token.value]) edits.push([token.start, token.end, names[token.value]]);
}
for (const [start, end, replacement] of edits.reverse()) source = source.slice(0, start) + replacement + source.slice(end);
module.exports = source;
