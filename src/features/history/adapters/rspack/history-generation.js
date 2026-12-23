"use strict";

const { parse } = require("../../../../webview/rspack-modules");
const { visit } = require("../../../../compatibility/visit");
const { resolveHistory, exportedHeader } = require("./resolve");
const { createHeaderDirectoryFilter } = require("../directory-filter-header");
const { createConversationPins } = require("../../runtime/conversation-pins");
const { PIN_STYLE } = require("../../runtime/pin-style");
const { createHistoryUI } = require("../../runtime/history-ui");
const { createStartupChat } = require("../../runtime/startup-chat");

// One renderer for the Rspack history generation. Build variants provide
// resolved capabilities; version-specific conditionals do not belong here.
function transformRspackHistory(source, { history, startup, directoryFilter = history, pins = history, startupHighlight = true, resolution }) {
  const highlight = startup && startupHighlight;
  if (source.includes("__cucRspack")) throw Error("Unrecognized Rspack history patch.");
  const { factory, description, profile } = resolveHistory(source, resolution);
  const load = factory.params[2].name;
  const bindings = new Map();
  for (const statement of factory.body.body) {
    for (const item of statement.declarations ?? []) {
      if (item.init?.type === "CallExpression" && item.init.callee.name === load)
        bindings.set(item.init.arguments[0].value, item.id.name);
    }
  }
  const roleId = role => description.imports[Object.entries(profile.roles.history.links).find(([, value]) => value === role)?.[0]];
  const imported = index => bindings.get(description.imports[index]);
  const [react, jsx, nativeRow] = ["react", "jsx", "nativeRow"].map(role => imported(profile.bindings[role]));
  const [scope, router, query, routes] = ["scope", "router", "query", "routes"].map(role => bindings.get(roleId(role)));
  const exported = (role, name) => (resolution?.modules[role]?.exports ?? profile.roles[role].exports)[profile.exports[name]];
  const workspaceId = resolution ? resolution.modules.workspace?.id : profile.standaloneWorkspaceId;
  const atom = exported("scope", "atom"), projects = exported("workspace", "projects");
  const location = exported("router", "location"), match = exported("router", "match"), navigate = exported("router", "navigate");
  const conversations = exported("query", "conversations"), isHome = exported("routes", "isHome");
  if ([react, jsx, scope, router, query, routes, nativeRow].some(binding => !binding))
    throw Error("Unsupported IDE Rspack history imports.");
  const at = node => source.slice(node.start, node.end);
  const functions = description.node.body.body.filter(node => node.type === "FunctionDeclaration");
  const one = (predicate, label) => {
    const matches = functions.filter(node => predicate(at(node)));
    if (matches.length !== 1) throw Error("Unsupported IDE Rspack " + label + ".");
    return matches[0];
  };
  const header = exportedHeader(description, profile.exports.header);
  if (!header) throw Error("Unsupported IDE Rspack exported header.");
  const items = one(text => text.includes("localConversations") && text.includes("useMemo"), "conversation list hook");
  const edits = [[header.id.start, header.id.end, "__cucRspackNativeHeader"]];
  let extra = `\nvar __cucRspackWorkspace=${workspaceId ? `()=>${scope}.${atom}(${load}(${JSON.stringify(workspaceId)}).${projects})` : "()=>({})"};
function __cucRspackWorkspaceLoaded(){return ${workspaceId ? `Object.hasOwn(${load}.m??{},${JSON.stringify(workspaceId)})` : "false"}}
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
    visit(description.node, node => {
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
  ${JSON.stringify(PIN_STYLE)},{location:()=>${router}.${location}(),match:path=>${router}.${match}(path),
  conversations:()=>${query}.${conversations}(),isHome:path=>${routes}.${isHome}(path)${highlight ? `,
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
  const location=(0,${router}.${location})(),navigate=(0,${router}.${navigate})(),projects=__cucRspackWorkspace(),query=${profile.snapshot ? `__cucRspackStartupQuery((0,${query}.${conversations})())` : `(0,${query}.${conversations})()`};
  const items=__cucRspackNativeItems(query.data??[]);
  ${react}.useEffect(()=>{__cucRspackStartup.update({location,navigate,projects,query,items})},[location,navigate,projects,query.data,query.isSuccess,query.isFetching,query.isError,items]);
  return (0,${jsx}.jsx)(__cucRspackNativeHeader,props);
}
`;
    if (profile.snapshot) extra += `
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

module.exports = { transformRspackHistory };
