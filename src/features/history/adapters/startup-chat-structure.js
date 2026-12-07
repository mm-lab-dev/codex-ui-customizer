"use strict";

const acorn = require("acorn");
const { createHash } = require("node:crypto");
const profiles = require("./structural-profiles.json");
const { fingerprint, matchProfile } = require("../../../compatibility/structural-match");
const { discoverHeader, exportedBindings, projectCandidates, reactFactoryFromInitializer } = require("./directory-filter-structure");

function parse(source) {
  try { return acorn.parse(source, { ecmaVersion: "latest", sourceType: "module" }); }
  catch (error) { throw Error("Unsupported IDE startup-chat module syntax.", { cause: error }); }
}
const digest = value => createHash("sha256").update(value).digest("hex");
const appModule = /^\.\/app-initial-[\w-]+\.js$/;
const projectCache = new Map(), validatedModules = new Map();

// Reviewed on the Windows 26.1117.41037 and 26.1117.31558 bundles. Keep
// dependency identities in these fingerprints so a call-target swap cannot
// masquerade as a variable rename. Module filenames come from the imports.
const historical = {
  header: {
    Zt: "01e90116b4dfea24343f31f02b8dba1c715e3af9511b8314ce114bb9357aab31",
    Mt: "3062d99406d473e52f84b96e6fe4d193275d345e4c9afe168aa4e32428efb9c9",
    Nt: "b01017694e0e1fa166ce267f037e348c15bf3bf7b8892c29b5637c47775c1b7e",
    Pt: "385c4ce9c69cdb0fa43d941b5e919d45ec23c2c0187b5b9297937e6d54a3f04f",
    At: "8718748cba3476e8e68d0bb7639a4471bf0a36fbfd6b524ca824bc81f71297e3",
    Lt: "4bd2d266dc4167f4fd0c6702c0d3f933f1e26848ea78e93d58b919e19b11b11a",
    Wt: "1d6b49b364f659f6a36078a458c7f0742b8322289a922d1b03a7d82a8f1bda4d",
    an: "738057b193e88e6bfec477b609b47adf2ccb77310499718b81aab56f4c8f2277",
  },
  router: {
    SJ: "0f8c8f17bfe2918a640eff5513c758eabe360f5600478e0c48d3165096153cba",
    _Xt: "13f0585449a86518bc095c9672f49c2792e6631e0e7c24381d33ed71d512b1c5",
    ZYt: "3573348b8f72dfca5ba2ea8b2893469390cb002909095f6da49fcf37f039d861",
    AWt: "f39140f208d8930b14dcaa40ec53ae4596bd86b2d88038360933801b4d120cb8",
    xJ: "6fb3be6fd63fe20eb42223a7c4318be9a24a24f0f9113f51cde3de070ebe3a20",
    m: "b60aba96ce94387d3137e5357dacd252ee71335f807b69f37c6d1ef24cce62cc",
    p: "208eab71a126bb79d0b98ab5423da0fab25cef505346fd6744620e61c62e36fd",
    Vf: "aa452096ddf2e32395f1cae144ec1154063bec7c4f4b426ffc0339093a1369c4",
    iDe: "8426519e6e930b5ba5e8a3cbcd3502cb17ab376302ac42827072ad63de988d5e",
  },
  query: {
    qGo: "fe6a9b2b2c100078e11b2f7c57570727c740d5502cdda093d3216673eb787378",
    HGo: "502d1ca8f1ef766973c9e66cf50fc6cb83733888acb86661109c26c79a3d1479",
  },
  projects: { hash: profiles[0].catalogPatterns.projects.hash, globals: ["Yy", "Q", "gd", "Py", "J"] },
};

function remember(cache, key, value) {
  if (cache.size >= 8) cache.delete(cache.keys().next().value);
  cache.set(key, value);
  return value;
}

function reviewedNodes(ast, fingerprints) {
  const definitions = ast.body.flatMap(node => {
    if (node.type === "FunctionDeclaration") return [node];
    if (node.type === "VariableDeclaration") return node.declarations.filter(item => item.init);
    return [];
  });
  const result = {};
  for (const [name, expected] of Object.entries(fingerprints)) {
    const matches = definitions.filter(item => item.id.name === name);
    if (matches.length !== 1) return null;
    const { hash, globals } = fingerprint(matches[0]);
    if (digest(JSON.stringify([hash, globals])) !== expected) return null;
    result[name] = matches[0];
  }
  return result;
}

function discoverStartupProjects(source, historicalLayout) {
  const key = `${historicalLayout}:${digest(source)}`;
  if (projectCache.has(key)) return projectCache.get(key);
  const ast = parse(source), exports = exportedBindings(ast), nodes = projectCandidates(ast, exports);
  const patterns = historicalLayout ? [historical.projects] : profiles.map(profile => profile.catalogPatterns.projects);
  const candidates = new Set();
  for (const projects of patterns) {
    const match = matchProfile(nodes, { projects }, [projects.globals[0]]);
    const aliases = exports.get(match?.matched.projects.id.name);
    if (aliases?.length === 1) candidates.add(aliases[0]);
  }
  if (candidates.size !== 1) throw Error("Unsupported IDE startup-chat workspace catalog.");
  return remember(projectCache, key, [...candidates][0]);
}

function discoverHistoricalHeader(source, catalogPath, ast = parse(source)) {
  if (reviewedNodes(ast, historical.header)) {
    function findImport(local, imported) {
      return ast.body.find(node => node.type === "ImportDeclaration" && appModule.test(node.source.value) &&
        node.specifiers.some(spec => spec.local.name === local && spec.imported?.name === imported));
    }
    const react = findImport("O", "tnt"), query = findImport("te", "ba"), main = findImport("De", "aB");
    const from = (module, specifiers) => specifiers.every(([local, imported]) => module && findImport(local, imported)?.source.value === module.source.value);
    const sameRouter = from(react, [["p", "XL"], ["i", "FR"], ["r", "C3"], ["c", "NR"]]);
    const sameQuery = from(query, [["H", "YXt"]]);
    const sameCatalog = from(main, [["Je", "p$t"], ["et", "xan"], ["pe", "$xn"], ["$e", "sp"], ["ve", "Kan"], ["Ve", "kSn"], ["de", "$Mn"]]);
    if (!sameRouter || !sameQuery || !sameCatalog || main.source.value !== catalogPath || new Set([main.source.value, react.source.value, query.source.value]).size !== 3 ||
        reactFactoryFromInitializer(ast.body.find(node => node.id?.name === "Wt")) !== "O" || !exportedBindings(ast).has("Zt"))
      throw Error("Unsupported IDE startup-chat imports for the 26.1117 header.");
    return { main, react, historicalQuery: query.source.value, query: "te", bindings: { Zt: "Zt", Pt: "Mt", c: "O", y: "r", d: "p", g: "i" } };
  }
  return null;
}

function discoverStartupHeader(source, catalogPath) {
  const historicalAdapter = discoverHistoricalHeader(source, catalogPath);
  if (historicalAdapter) return historicalAdapter;
  const adapter = discoverHeader(source);
  if (adapter.main.source.value !== catalogPath) throw Error("Unsupported IDE startup-chat workspace catalog import.");
  return adapter;
}

function validateHistoricalStartupModule(source, kind) {
  const key = `${kind}:${digest(source)}`;
  if (validatedModules.has(key)) return validatedModules.get(key);
  const ast = parse(source), exports = exportedBindings(ast);
  const required = kind === "router" ? { SJ: "QL", AWt: "FR", xJ: "XL", m: "tnt", Vf: "C3" } : { qGo: "ba" };
  if (!reviewedNodes(ast, historical[kind]) || !Object.entries(required).every(([name, alias]) => exports.get(name)?.includes(alias)))
    throw Error(`Unsupported IDE startup-chat 26.1117 ${kind} module.`);
  return remember(validatedModules, key, kind === "router" ? "QL" : true);
}

module.exports = { discoverHistoricalHeader, discoverStartupHeader, discoverStartupProjects, validateHistoricalStartupModule };
