"use strict";

// Imported service mocks for 26.1123.92249; native functions stay unchanged.
const acorn = require("acorn");
let source = require("./verify-ide-latest-mocks.cjs");
const names = { Xe: "We", W: "J", ze: "Le", c: "h", oe: "x", De: "Ae", q: "K", we: "ke",
  ae: "o", $e: "et", et: "tt", le: "ve", a: "ee", n: "D", ue: "ce", R: "re", u: "l", k: "A",
  xe: "ue", P: "z", re: "ae", g: "s", z: "L", Ve: "Be", Oe: "Ee", V: "xe", He: "$e", se: "De", fe: "pe", ge: "_e" };
const tokens = [...acorn.tokenizer(source, { ecmaVersion: "latest" })], edits = [];
for (const [index, token] of tokens.entries()) {
  const previous = tokens[index - 1]?.type.label, next = tokens[index + 1]?.type.label;
  const property = previous === "." || previous === "?." || next === ":" && ["{", ","].includes(previous);
  if (!property && token.type.label === "name" && names[token.value]) edits.push([token.start, token.end, names[token.value]]);
}
for (const [start, end, replacement] of edits.reverse()) source = source.slice(0, start) + replacement + source.slice(end);
module.exports = source + "\nq=()=>cache;";
