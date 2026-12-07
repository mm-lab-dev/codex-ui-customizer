"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const acorn = require("acorn");
const vm = require("node:vm");
const { transformHeader } = require("../src/features/history/adapters/directory-filter-header");
const { reactFactoryFromInitializer } = require("../src/features/history/adapters/directory-filter-structure");
const { rebuildReviewed } = require("./helpers/rebuild-module");
const native = require("./fixtures/codex-react-factories-26.1123.92249.cjs");
const parse = source => acorn.parse(source, { ecmaVersion: "latest", sourceType: "module" });

test("native React and compiler factories have different contracts", () => {
  assert.equal(typeof native.react().useEffect, "function");
  assert.equal(typeof native.react().useMemo, "function");
  assert.equal(typeof native.compiler().c, "function");
  assert.equal(native.compiler().useEffect, undefined);
  assert.equal(native.compiler().useMemo, undefined);
});

test("startup uses the real native React factory in exact and rebuilt headers", async () => {
  const original = await fs.readFile(path.join(__dirname, "fixtures/codex-ide-header-26.1123.92249.txt"), "utf8");
  for (const rebuilt of [false, true]) for (const directoryFilter of [false, true]) {
    const names = rebuilt ? rebuildReviewed(original, "26.1123.92249", "header", { prefix: "native_" }) : null;
    const source = names?.source ?? original, ast = parse(source);
    const initializer = ast.body.find(n => n.id?.name === (names?.names.Wt ?? "Wt"));
    const reactBinding = reactFactoryFromInitializer(initializer);
    const patched = transformHeader(source, { directoryFilter, startupChat: true }), generated = parse(patched);
    const wrapper = generated.body.find(n => n.id?.name === (names?.names.Zt ?? "Zt"));
    const aliases = generated.body.find(n => n.type === "VariableDeclaration" && n.declarations.some(d => d.id.name === "__cucStartupNative"));
    const rows = [{ conversationId: "one" }], supplied = [];
    const context = { __cucStartupNavigate: () => () => {}, __cucStartupProjects: {}, __cucDirectoryOriginalPt: value => value,
      __cucStartupOriginalHeader() {}, __cucStartupChat: { update: value => supplied.push(value) } };
    const bindings = { We: native.react, q: native.compiler, et: () => ({ pathname: "/new" }), Le: () => ({}), ce: () => ({ data: rows }),
      Mt: value => value, J: () => ({ jsx: (component, props) => ({ component, props }) }) };
    for (const [name, value] of Object.entries(bindings)) context[names?.names[name] ?? name] = value;
    assert.equal(context[reactBinding], native.react, "use the factory called by the native memo namespace");
    const internals = native.react().__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE, previous = internals.H;
    internals.H = { useEffect: effect => effect() };
    try {
      vm.createContext(context);
      if (aliases) vm.runInContext(patched.slice(aliases.start, aliases.end), context);
      vm.runInContext(`(${patched.slice(wrapper.start, wrapper.end)})({})`, context);
      assert.equal(supplied.length, 1);
      assert.equal(supplied[0].items, rows);
      if (!rebuilt) {
        // This reproduces the reported 0.6.8 failure with the real compiler
        // factory, ensuring the fixture cannot mask this mistake as React.
        const broken = patched.slice(wrapper.start, wrapper.end).replace("We().useEffect", "q().useEffect");
        assert.throws(() => vm.runInContext(`(${broken})({})`, context), /useEffect is not a function/);
      }
    } finally { internals.H = previous; }
  }
});
