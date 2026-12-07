"use strict";

const acorn = require("acorn");
const { createHash } = require("node:crypto");
const { fingerprint } = require("../../../compatibility/structural-match");
const { exportedBindings, projectCandidates, reactFactoryFromInitializer } = require("./directory-filter-structure");
const workspaceShape = require("./structural-profiles.json")[0].catalogPatterns.projects.hash;

// Reviewed against the Windows bundles. Module paths come from their imports.
const layouts = [
  {
    popup: "vn", rows: { Le: "task", Tn: "conversationId", En: "item" }, react: "v", jsxImport: "n", useProjects: "l",
    header: "Fn", initializer: "Dn", location: "p", query: "z", items: "fn", itemsId: "id", navigation: "slt",
    imports: { p: "alt", l: "Slt", z: "bc", v: "nLt", n: "$At" },
    workspace: ["Ey", "Q", "hs", "hy", "q"],
    headerChecks: {
      vn: "551c83324c5fe24e480e9b17f93504ae891eac1a29081afd31d1f38cd49c4970",
      Lt: "fd5d1717d1a4f670585be8be357b7cfe7f32fa02069c0c6a0341e4e62f775ae6",
      Dn: "ca43084d3ca90e2d185a9ad04316aa1486fa6f07743050fa117d3e30d98049a1",
    },
    startupChecks: {
      Fn: "3a2b04034219617f5028cc49fd52a032b602da4d0e01bf1a385728000a51bfa1",
      fn: "070ef42409e811941d37acaa9323fe40cbb78c4bdcbc6c0e07f65a7619b472c6",
      pn: "99f6e44cd61723ff78c66e27637e11f04531d893aaee5c9c8986ae6464189b4a",
    },
    scopeCheck: ["ARt", "49917193310d007b24287afea0fb3274ec2a8063921868322933887d87a9fc55"],
    queryCheck: ["Uva", "718c67332ea7aacd7905007d48f73ee93e6aff1752a88dadf08d8f8f1fa7f242"],
    routerChecks: {
      Wq: "07541be716589923b3b04dce62c16e84dfaa27e9fb1af1711b842b51bb6d6b2a",
      Gq: "f10b58a53f3d46e0b73cd0c9b88065d755cb582ca79999b5782f8caab6a22fde",
      QBt: "8061da47501362add3374572737553ed18970d8530ef69c8f672150883ee6e9c",
      NBt: "450e5c0d691966ea8e8c8e385a84229627c89ac4020b57342010a22a8dcc12a3",
    },
    locationFunction: "Wq", navigationFunction: "Gq",
  },
  {
    popup: "Cn", rows: { ft: "task", jn: "conversationId", Mn: "item" }, react: "u", jsxImport: "d", useProjects: "te",
    header: "Vn", initializer: "Nn", location: "ne", query: "vt", items: "_n", itemsId: "conversationId", navigation: "O", split: true,
    imports: { ne: "E", te: "u", vt: "r", u: "rS", d: "ym" },
    workspace: ["B", "l", "t", "x", "s"],
    headerChecks: {
      Cn: "934dbb91686ebecd2e650d5c14767d21ae3fd2292281502d575ef13545b44bb7",
      Ht: "e23a32b21beeebdbef8a8676918fb327a0cce58e56b3edbf01c827bdbe37eb08",
      Nn: "275118b2fc27dd49496c7235f315a74060c50a78a9e666b67f56784927f45477",
    },
    startupChecks: {
      Vn: "6676da475e1cec559a3e2cf74a584b6da360b6116bb1d8ef297d7fd16f3d7e52",
      _n: "cf5fe9be98edfaf841b86a01ecff33aadc438089362edc31d97b4f2711f96d2c",
      vn: "ce3e9dd1126ac74fa0ecb46e027c1142b512c91ec91f0a6ab91ef95c8f4c0618",
    },
    scopeCheck: ["Fa", "1ae1a62c8a168dfcf10e68ee5ed8e0da9f9b709626e0a7dc85abbb8efffe5098"],
    queryCheck: ["Y", "a29d76cf20b61cd10b1f80c336d1a4cd2eef0260337b31e4fd070812a6f978e3"],
    routerChecks: {
      W: "4d0613c5c1b243c26daa06b51d131f579738ce95def3373a62715d7c344648a9",
      jt: "01f68f8f869f5b854d213c20e144c27f3d38463816d3ec24a3ccb5427b726140",
      $t: "d5124c365066d174002a190d14237bef28d7e526319814f42a5750e5b8f7cabf",
      Mt: "0eca334cfda6d0206fd4cf62d3b13ed26956e5160e7bce6272943ac5a83c8eb5",
    },
    locationFunction: "W", navigationFunction: "jt",
  },
  {
    popup: "Fn", rows: { Se: "task", Un: "conversationId", Wn: "item" }, react: "k", jsxImport: "l", useProjects: "s",
    header: "$n", initializer: "Gn", location: "_", query: "z", items: "kn", itemsId: "conversationId", navigation: "$F",
    imports: { _: "ZF", s: "LI", z: "wi", k: "yit", l: "O6" },
    workspace: ["Fv", "Q", "wu", "yv", "q"],
    headerChecks: {
      Fn: "55a332cc3258d1610e66e964191add6c57d913389a941f739e12e68cc48c5f89",
      en: "2098841f0d23235fc8c8a536798e7f70401d6a1bc0b189ec7dd15359fcac8f97",
      Gn: "2548b717864bf03ced0ab7f4dac07273bb5039934eda6da410c33a8a51eb3cd6",
    },
    startupChecks: {
      $n: "4677dfabe99a3e9ea6322a9f47aa644e940db21a701a51681ac8cdacef49c76f",
      kn: "a5b64f907165a8fe92fefc573a32e3a240635683b0035278d6cc73340250718c",
      An: "afdabdc1f20678c1b1a7c482f3d996b3a6d9e2de75ba1ee0dd1f78f5137f5242",
    },
    scopeCheck: ["C3t", "e9842e687e43f612633dca39bffe8a399367639e4b99ca51764294075f3fbb9b"],
    queryCheck: ["Zvi", "7a526f620f7eec5634b75040b101fad0ea7148133ffa5a6a182d8ec7d0905bb2"],
    routerChecks: {
      dY: "66ddf559d3b6808ef98982500a5aa073109ca58caa10b908a287b636e48a5cbf",
      fY: "35bfb877b2d654327ebe2bc5967baf03530ddbc95ca0239c8e7e8faf13ce35f7",
      sen: "cf53cb2c942237c7e92db5bfc9b5c1cfb0d6942de1e0de1b1769c92f6be52a4a",
      H9t: "14f572f425854b341663d79e822c8a09c9147dce140031d0dcb2bbe8f34032df",
    },
    locationFunction: "dY", navigationFunction: "fY",
  },
];

const parse = source => acorn.parse(source, { ecmaVersion: "latest", sourceType: "module" });
const digest = value => createHash("sha256").update(value).digest("hex");

function matches(functions, checks) {
  return Object.entries(checks).every(([name, expected]) => {
    const node = functions.get(name);
    if (!node) return false;
    const { hash, globals } = fingerprint(node);
    return digest(JSON.stringify([hash, globals])) === expected;
  });
}

function reviewedImports(ast) {
  return new Map(ast.body.filter(node => node.type === "ImportDeclaration").flatMap(node =>
    node.specifiers.map(spec => [spec.local.name, { name: spec.imported?.name, file: node.source.value }])));
}

function discoverMixedHistory(source, split, startup) {
  if (!source.includes("cloudtasksQuery") || !source.includes("recent-tasks-search")) return null;
  const ast = parse(source), imports = reviewedImports(ast);
  const functions = new Map(ast.body.filter(node => node.type === "FunctionDeclaration").map(node => [node.id.name, node]));
  const candidates = layouts.filter(layout => Boolean(layout.split) === split && matches(functions, layout.headerChecks));
  if (!candidates.length) return null;
  if (candidates.length !== 1) throw Error("Unsupported IDE mixed history: ambiguous popup.");
  const [layout] = candidates;
  const { react, jsxImport, useProjects, location, query } = layout;
  if (!Object.entries(layout.imports).every(([local, name]) => imports.get(local)?.name === name) ||
      reactFactoryFromInitializer(functions.get(layout.initializer)) !== react || imports.get(react).file !== imports.get(jsxImport).file)
    throw Error("Unsupported IDE mixed history imports.");
  if (startup && (!matches(functions, layout.startupChecks) || !exportedBindings(ast).get(layout.header)?.includes("t")))
    throw Error("Unsupported IDE mixed history startup header.");
  return { ...layout, hash: layout.headerChecks[layout.popup], jsx: `${jsxImport}().jsx`,
    scopeFile: imports.get(useProjects).file, routerFile: imports.get(location).file, queryFile: imports.get(query).file };
}

const validated = new Map();
function cached(key, create) {
  if (validated.has(key)) return validated.get(key);
  const value = create();
  if (validated.size >= 24) validated.delete(validated.keys().next().value);
  validated.set(key, value);
  return value;
}

function mixedProjects(source, layout) {
  return cached(`${layout.popup}:projects:${layout.scopeFile}:${digest(source)}`, () => {
    const ast = parse(source), exports = exportedBindings(ast);
    const candidates = projectCandidates(ast, exports).filter(({ signature }) => signature.hash === workspaceShape &&
      signature.globals.slice(1).every((name, index) => name === layout.workspace[index + 1]));
    const aliases = exports.get(candidates[0]?.node.id.name);
    const imports = reviewedImports(ast);
    if (candidates.length !== 1 || aliases?.length !== 1 || layout.split &&
        ![["s", "k"], ["l", "t"]].every(([local, name]) => imports.get(local)?.file === layout.scopeFile && imports.get(local)?.name === name))
      throw Error("Unsupported IDE mixed history workspace catalog.");
    return aliases[0];
  });
}

function validateMixedModule(source, layout, role) {
  return cached(`${layout.popup}:${role}:${digest(source)}`, () => {
    const ast = parse(source), exports = exportedBindings(ast);
    const functions = new Map(ast.body.filter(node => node.type === "FunctionDeclaration").map(node => [node.id.name, node]));
    const [scope, scopeHash] = layout.scopeCheck, [query, queryHash] = layout.queryCheck;
    const required = role === "scope" ? { [scope]: layout.imports[layout.useProjects] }
      : role === "query" ? { [query]: layout.imports[layout.query] }
      : { [layout.locationFunction]: layout.imports[layout.location], [layout.navigationFunction]: layout.navigation };
    const checks = role === "scope" ? { [scope]: scopeHash } : role === "query" ? { [query]: queryHash } : layout.routerChecks;
    if (!matches(functions, checks) || !Object.entries(required).every(([name, alias]) => exports.get(name)?.includes(alias)))
      throw Error(`Unsupported IDE mixed history ${role} module.`);
    return true;
  });
}

module.exports = { discoverMixedHistory, mixedProjects, validateMixedModule };
