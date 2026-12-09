"use strict";

const fs = require("node:fs/promises");
const { createHash } = require("node:crypto");
const { factories, parse, walkStartupChunks } = require("../../../webview/rspack-modules");
const { fingerprint } = require("../../../compatibility/structural-match");
const { visit } = require("../../../compatibility/visit");
const { createHeaderDirectoryFilter } = require("./directory-filter-header");
const { createConversationPins } = require("../runtime/conversation-pins");
const { PIN_STYLE } = require("../runtime/pin-style");
const { createHistoryUI } = require("../runtime/history-ui");
const { createStartupChat } = require("../runtime/startup-chat");

// These profiles verify the modules reached by the loader. Chunk paths come
// from the current bootstrap. Names declared inside a factory may change.
const reviewed = {
  history: ["WjL2", "0cae71296a3fe857792f9047cddf45aaaea72c14287415d0c9db6ddd1175f3f5"],
  workspace: ["ndjw", "585cdb29c9c8a4f7de9a00b9364dc626e2b4aee351cf59e9a110bf67247a85e1"],
  router: ["Ywss", "50e03f4d7d06fc87d3db10717fb8f0ab64b9dc7e9efdab2f32998a8bc856cb34"],
  query: ["u0fC", "789be070e0911c6fb160b831d8b5d29c460d70c4ee1d722031d1aa3f8b34d017"],
  scope: ["Q840", "1bb06b7d9f47298a8f2c330a22461e999d19cd1a23d4a335bd94ccc734f319ea"],
  routes: ["ad0f", "228e869f7bd2ce0fdd72c4fc8921c925b3bd95bd3366fdda8c58ee784c35805b"],
};
// 26.1204 splits the atom hooks into a re-export module and changes the
// recent-conversations hook from a query result to an atom-backed snapshot.
const reviewed1204 = {
  ...reviewed,
  history: ["WjL2", "49472980debb54632158dcfb95551774804e83b47c7a93c6882e72d4b42c52dd"],
  workspace: ["ndjw", "2fbada5e9dee903f1d99c7c0c687efa70b5c0beecfa21e6d0816c5f262eafff2"],
  query: ["u0fC", "8ff437b1adfebf4c127729f527dab11913fc8d5426db8d9338acd24a6a0e951c"],
  scope: ["xIlt", "efb196ecda254d2d6631b913d8c43a26c0129dee1025903520dea875c70cff69"],
};
const verifiedDependencies = new Map();

async function discoverRspackHistoryFiles(layout) {
  const history = [], support = {};
  const roles = ["workspace", "router", "query", "routes"];
  // This layout loads two equivalent copies through the first three levels
  // of startup dependencies. Require both before planning any changes.
  await walkStartupChunks(layout, 3, ({ file, source }) => {
    if (source.includes("recent-tasks-search") && source.includes("header.recentTasks.seeAll")) history.push(file);
    for (const role of roles) {
      if (!source.includes(reviewed[role][0] + "(")) continue;
      if (support[role] && support[role] !== file) throw Error(`Unsupported IDE Rspack: ambiguous ${role} module.`);
      support[role] = file;
    }
  });
  if (history.length !== 2) throw Error(`Unsupported IDE Rspack: expected two reachable history copies, found ${history.length}.`);
  return { history, ...support };
}

function verifyFactory(ast, role, profile = reviewed) {
  const [key, hash] = profile[role];
  const found = factories(ast).filter(node => (node.key?.name ?? node.key?.value) === key);
  if (found.length !== 1 || fingerprint(found[0].value).hash !== hash)
    throw Error(`Unsupported IDE Rspack ${role} module structure.`);
  return found[0].value;
}

async function verifyRspackHistoryModules(target, { directoryFilter = true, pins = directoryFilter, startupChat = false } = {}) {
  // Select one complete reviewed profile; never mix old and new dependencies.
  if (!target.query) throw Error("Unsupported IDE Rspack query module location.");
  const querySource = await fs.readFile(target.query, "utf8");
  const queryAst = parse(querySource);
  const queryFactory = factories(queryAst).find(node => (node.key?.name ?? node.key?.value) === "u0fC");
  const profile = queryFactory && fingerprint(queryFactory.value).hash === reviewed1204.query[1] ? reviewed1204 : reviewed;
  const roles = ["query", "router"];
  if (directoryFilter || startupChat) roles.push("workspace", "scope");
  if (directoryFilter || pins || startupChat) roles.push("routes");
  const loaded = new Map([[target.query, { source: querySource, ast: queryAst,
    hash: createHash("sha256").update(querySource).digest("hex") }]]);
  for (const role of roles) {
    const file = role === "scope" ? target.query : target[role];
    if (!file) throw Error(`Unsupported IDE Rspack ${role} module location.`);
    if (!loaded.has(file)) {
      const source = await fs.readFile(file, "utf8");
      loaded.set(file, { source, hash: createHash("sha256").update(source).digest("hex") });
    }
    const dependency = loaded.get(file);
    const checked = verifiedDependencies.get(dependency.hash);
    const checkKey = profile.query[1] + ":" + role;
    if (checked?.has(checkKey)) continue;
    verifyFactory(dependency.ast ??= parse(dependency.source), role, profile);
    if (verifiedDependencies.size >= 12 && !checked) verifiedDependencies.delete(verifiedDependencies.keys().next().value);
    verifiedDependencies.set(dependency.hash, new Set([...(checked ?? []), checkKey]));
  }
}

function transformRspackHistory(source, { history, startup, directoryFilter = history, pins = history, startupHighlight = true }) {
  const highlight = startup && startupHighlight;
  if (source.includes("__cucRspack")) throw Error("Unrecognized Rspack history patch.");
  const ast = parse(source);
  const candidate = factories(ast).find(node => (node.key?.name ?? node.key?.value) === "WjL2");
  const modern = candidate && fingerprint(candidate.value).hash === reviewed1204.history[1];
  const factory = verifyFactory(ast, "history", modern ? reviewed1204 : reviewed);
  const load = factory.params[2].name;
  const bindings = new Map();
  for (const statement of factory.body.body) {
    for (const item of statement.declarations ?? []) {
      if (item.init?.type === "CallExpression" && item.init.callee.name === load)
        bindings.set(item.init.arguments[0].value, item.id.name);
    }
  }
  const [react, jsx, scope, router, query, routes, nativeRow] =
    ["zd8w", "ABep", modern ? "xIlt" : "Q840", "Ywss", "u0fC", "ad0f", modern ? "QnqF" : "fDEB"].map(id => bindings.get(id));
  if ([react, jsx, scope, router, query, routes, nativeRow].some(binding => !binding))
    throw Error("Unsupported IDE Rspack history imports.");
  const at = node => source.slice(node.start, node.end);
  const functions = factory.body.body.filter(node => node.type === "FunctionDeclaration");
  const one = (predicate, label) => {
    const matches = functions.filter(node => predicate(at(node)));
    if (matches.length !== 1) throw Error("Unsupported IDE Rspack " + label + ".");
    return matches[0];
  };
  const header = one(text => text.includes("desktopDeepLinkConversationId"), "startup header");
  const items = one(text => text.includes("localConversations") && text.includes("useMemo"), "conversation list hook");
  const edits = [[header.id.start, header.id.end, "__cucRspackNativeHeader"]];
  let extra = `\nvar __cucRspackWorkspace=()=>${scope}.Ul(${load}("ndjw").Gv);
function __cucRspackWorkspaceLoaded(){return Object.hasOwn(${load}.m??{},"ndjw")}
`;
  if (history || startup) {
    const popup = one(text => text.includes("autoFocusSearch") && text.includes("useDeferredValue"), "history popup");
    const inline = one(text => text.includes("mergedTasks") && text.includes("header.recentTasks.seeAll"), "home history list");
    let emptyCount = 0;
    visit(inline, node => {
      if (node.type !== "ReturnStatement" || node.argument?.type !== "Literal" || node.argument.value !== null) return;
      if (directoryFilter) edits.push([node.argument.start, node.argument.end, `(0,${jsx}.jsx)(__cucRspackGet().Empty,{})`]);
      emptyCount++;
    });
    if (emptyCount !== 1) throw Error("Unsupported IDE Rspack empty home list.");
    edits.push([popup.id.start, popup.id.end, "__cucRspackNativePopup"]);
    edits.push([items.id.start, items.id.end, "__cucRspackNativeItems"]);
    let rowCount = 0;
    visit(factory, node => {
      if (node.type !== "CallExpression" || node.callee.type !== "SequenceExpression" ||
          node.arguments[1]?.type !== "ObjectExpression") return;
      const component = node.arguments[0];
      if (component?.type !== "MemberExpression" || component.object.name !== nativeRow || component.property.name !== "h") return;
      const fields = node.arguments[1].properties;
      const id = fields.find(field => field.key?.name === "conversationId")?.value;
      const host = fields.find(field => field.key?.name === "hostId")?.value;
      if (id?.type !== "MemberExpression" || host?.type !== "MemberExpression" ||
          id.property.name !== "conversationId" || host.property.name !== "hostId" || at(id.object) !== at(host.object))
        throw Error("Unsupported IDE Rspack conversation identity.");
      const key = node.arguments[2] ? "," + at(node.arguments[2]) : "";
      edits.push([node.start, node.end, `(0,${jsx}.jsx)(__cucRspackGet().Row,{row:${at(id.object)},children:${at(node)}}${key})`]);
      rowCount++;
    });
    if (rowCount !== 2) throw Error("Unsupported IDE Rspack conversation row boundaries.");
    extra += `
/* codex-ui-customizer:directory-filter:${history ? "history-popup:v1" : "startup-highlight:v1"} */
var __cucRspackUI;
function __cucRspackGet(){return __cucRspackUI??=(${createHistoryUI.toString()})(
  ${react},${jsx}.jsx,(${createHeaderDirectoryFilter.toString()}),(${createConversationPins.toString()}),
  ${JSON.stringify(PIN_STYLE)},{location:()=>${router}.zy(),match:path=>${router}.RQ(path),
  conversations:()=>${query}.H(),isHome:path=>${routes}.n(path)${highlight ? `,
  latest:(conversations,projects)=>__cucRspackStartup.latest(__cucRspackNativeItems(conversations),projects)` : ""}},document,window,{directoryFilter:${directoryFilter},pins:${pins},startup:${Boolean(highlight)}})}
function ${items.id.name}(conversations){return __cucRspackGet().useMerged(__cucRspackNativeItems(conversations))}
function ${popup.id.name}(props){return (0,${jsx}.jsx)(__cucRspackGet().Popup,{native:__cucRspackNativePopup,props})}
function __cucRspackHeaderWithWorkspace(props){
  return (0,${jsx}.jsx)(__cucRspackGet().Header,{native:${startup ? "__cucRspackStartupHeader" : "__cucRspackNativeHeader"},props,workspace:__cucRspackWorkspace()});
}
function ${header.id.name}(props){
  return ${directoryFilter || startup}&&__cucRspackWorkspaceLoaded()?(0,${jsx}.jsx)(__cucRspackHeaderWithWorkspace,props):
    (0,${jsx}.jsx)(__cucRspackGet().Header,{native:__cucRspackNativeHeader,props});
}
`;
  } else {
    extra += `
function ${header.id.name}(props){return (0,${jsx}.jsx)(__cucRspackWorkspaceLoaded()?__cucRspackStartupHeader:__cucRspackNativeHeader,props)}
`;
  }
  if (startup) {
    extra += `
/* codex-ui-customizer:directory-filter:startup-chat:v1 */
var __cucRspackStartup=(${createStartupChat.toString()})(document,window);
function __cucRspackStartupHeader(props){
  const location=(0,${router}.zy)(),navigate=(0,${router}.Zp)(),projects=__cucRspackWorkspace(),query=${modern ? `__cucRspackStartupQuery((0,${query}.H)())` : `(0,${query}.H)()`};
  const items=__cucRspackNativeItems(query.data??[]);
  ${react}.useEffect(()=>{__cucRspackStartup.update({location,navigate,projects,query,items})},[location,navigate,projects,query.data,query.isSuccess,query.isFetching,query.isError,items]);
  return (0,${jsx}.jsx)(__cucRspackNativeHeader,props);
}
`;
    if (modern) extra += `
function __cucRspackStartupQuery(snapshot){
  return {...snapshot,isSuccess:snapshot.isFetched===true&&!snapshot.isLoading,isError:false};
}
`;
  }
  edits.push([factory.body.end - 1, factory.body.end - 1, extra]);
  let result = source;
  for (const [start, end, replacement] of edits.sort((left, right) => right[0] - left[0]))
    result = result.slice(0, start) + replacement + result.slice(end);
  parse(result);
  return result;
}

module.exports = { discoverRspackHistoryFiles, transformRspackHistory, verifyRspackHistoryModules };
