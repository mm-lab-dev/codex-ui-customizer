"use strict";

const acorn = require("acorn");
const { createHash } = require("node:crypto");
const hash = value => createHash("sha256").update(value).digest("hex");
const { createConversationPins } = require("../runtime/conversation-pins");
const { createPersistentPinState } = require("../runtime/persistent-pin-state");
const { createPinRefresh } = require("../runtime/pin-refresh");
const { createStartupChat } = require("../runtime/startup-chat");
const { discoverHeader, reviewedCatalog, reviewedHeader } = require("./directory-filter-structure");
const { visit } = require("../../../compatibility/visit");

// Injected into the IDE header module, where both the home preview and the
// searchable history popover obtain their merged conversation list.
function createHeaderDirectoryFilter(React, jsx, useProjects, storage, events, language, pinning, { directoryFilter = true } = {}) {
  const listeners = new Set(), saved = new Map();
  const ja = language?.startsWith("ja");
  const text = ja ? { current: "cwd", scope: "会話の表示範囲", currentDescription: "現在の作業ディレクトリの会話", unknown: "所属不明", empty: "このフォルダーの会話はありません", open: "フォルダーを開いてください" } :
    { current: "cwd", scope: "Conversation scope", currentDescription: "Chats in the current working directory", unknown: "Unknown folder", empty: "No chats in this folder", open: "Open a folder to filter conversations" };
  const normalize = value => {
    if (typeof value !== "string" || !value) return null;
    let result = value.replace(/\\/g, "/");
    const windows = /^[a-z]:\//i.test(result) || result.startsWith("//");
    if (!windows && !result.startsWith("/")) return null;
    result = result.replace(/\/+$/, "") || "/";
    return windows ? result.toLowerCase() : result;
  };
  const subscribe = listener => { listeners.add(listener); return () => listeners.delete(listener); };
  const notify = () => { for (const listener of listeners) listener(); };
  events.addEventListener("storage", event => {
    if (event.key == null || event.key.startsWith("codex-ui-customizer.directory-scope.v1:")) { saved.clear(); notify(); }
  });
  function read(key) {
    if (!saved.has(key)) {
      let mode; try { mode = storage?.getItem(key); } catch { /* Memory fallback. */ }
      saved.set(key, mode === "all" ? "all" : "directory");
    }
    return saved.get(key);
  }
  function useScope() {
    const projects = directoryFilter ? useProjects() : {};
    const roots = [...new Set(Object.values(projects ?? {}).flatMap(project => project.rootPaths ?? []).map(normalize).filter(Boolean))].sort();
    const key = "codex-ui-customizer.directory-scope.v1:" + JSON.stringify(roots);
    const mode = React.useSyncExternalStore(subscribe, () => read(key), () => "directory");
    return { roots, key, mode: roots.length ? mode : "all" };
  }
  function Controls() {
    const scope = useScope();
    if (!directoryFilter) return null;
    const select = mode => {
      saved.set(scope.key, mode);
      try { storage?.setItem(scope.key, mode); } catch { /* Memory fallback. */ }
      notify();
    };
    return jsx("span", {
      role: "group", "aria-label": text.scope, "data-cuc-directory-scope": "ide-header", "data-cuc-scope-mode": scope.mode,
      className: "no-drag",
      style: { display: "inline-flex", flexShrink: 0, fontSize: "12px", border: "1px solid var(--vscode-dropdown-border, #555)", borderRadius: "5px", overflow: "hidden" },
      children: ["all", "directory"].map(mode => jsx("button", {
        key: mode, type: "button", "data-cuc-scope": mode, "aria-pressed": scope.mode === mode, "data-selected": scope.mode === mode,
        "aria-label": mode === "all" ? "all" : text.currentDescription,
        title: mode === "all" ? "all" : scope.roots.length ? text.currentDescription + "\n" + scope.roots.join("\n") : text.open,
        disabled: mode === "directory" && !scope.roots.length, onClick: () => select(mode),
        style: { border: 0, padding: "3px 7px", lineHeight: "16px", fontSize: "inherit", fontWeight: scope.mode === mode ? 600 : 400, color: scope.mode === mode ? "#fff" : "inherit", boxShadow: scope.mode === mode ? "inset 0 0 0 1px var(--vscode-focusBorder, #007fd4)" : "none", whiteSpace: "nowrap", cursor: "pointer", background: scope.mode === mode ? "#173e76" : "transparent", opacity: mode === "directory" && !scope.roots.length ? 0.4 : 1 },
        children: mode === "all" ? "all" : text.current,
      })),
    });
  }
  function metadata(item) {
    if (item.conversation) return item.conversation;
    if (item.pendingThreadStart) return { cwd: item.pendingThreadStart.task?.cwd, hostId: item.pendingThreadStart.task?.hostId ?? "local" };
    const worktree = item.pendingWorktree;
    return { cwd: worktree?.sourceWorkspaceRoot ?? worktree?.worktreeWorkspaceRoot, hostId: worktree?.hostId };
  }
  function belongs(item, roots) {
    const row = metadata(item), cwd = normalize(row.cwd);
    return row.hostId === "local" && cwd != null && roots.some(root => cwd === root || cwd.startsWith(root === "/" ? root : root + "/"));
  }
  function useMerged(items) {
    const scope = useScope();
    const ordered = pinning.useOrdered(items);
    return React.useMemo(() => !directoryFilter || scope.mode === "all" ? ordered : ordered.filter(item => belongs(item, scope.roots)), [ordered, scope.mode, scope.key]);
  }
  function useFolderSuffix(row, previous) {
    const scope = useScope();
    if (!directoryFilter || scope.mode !== "all") return previous;
    const cwd = row?.cwd, host = row?.hostId && row.hostId !== "local" ? row.hostId + ": " : "";
    const folder = typeof cwd === "string" && cwd ? cwd.replace(/\\/g, "/").replace(/\/+$/, "").split("/").pop() || cwd : text.unknown;
    return jsx("span", { style: { display: "inline-flex", alignItems: "center", gap: "4px", minWidth: 0, maxWidth: "120px", flexShrink: 1, overflow: "hidden", verticalAlign: "middle" }, children: [
      jsx("span", { key: "native", style: { display: "contents" }, children: previous }),
      jsx("span", { key: "folder", "data-cuc-folder": "", title: host + (cwd || text.unknown), style: { display: "inline-block", maxWidth: "120px", minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", opacity: 0.65, fontSize: "11px" }, children: host + folder }),
    ] });
  }
  function Empty() {
    return jsx("div", { role: "status", style: { padding: "6px 0", opacity: 0.65, fontSize: "12px" }, children: text.empty });
  }
  function Toolbar() {
    return jsx("span", { className: "no-drag", style: { display: "inline-flex", alignItems: "center", gap: "4px" }, children: [
      jsx(pinning.Menu, { key: "pins" }), jsx(Controls, { key: "scope" }),
    ] });
  }
  return { Controls, Toolbar, useMerged, useFolderSuffix, Empty };
}

function transformHeader(source, options = {}) {
  if (options.catalogAdapter?.structural) return transformReviewedHeader(source, options, discoverHeader(source, options.catalogAdapter));
  try { return transformReviewedHeader(source, options); }
  catch (error) {
    if (!error.message.startsWith("Unsupported")) throw error;
    // The fallback proves the whole reviewed graph before producing edits.
    return transformReviewedHeader(source, options, discoverHeader(source, options.catalogAdapter));
  }
}

function transformReviewedHeader(source, { directoryFilter = true, pins = directoryFilter, startupChat = false, navigationExport, catalogAdapter } = {}, adapter) {
  if (source.includes("__cucDirectory") || source.includes("codex-ui-customizer:directory-filter")) throw Error("Unrecognized directory-filter header patch.");
  const ast = acorn.parse(source, { ecmaVersion: "latest", sourceType: "module" });
  const functions = new Map(ast.body.filter(node => node.type === "FunctionDeclaration").map(node => [node.id.name, node]));
  const refreshed = source.includes("t1t as Ae");
  const latest = refreshed || source.includes("e1t as De");
  const modern = Boolean(adapter) || latest || source.includes("Q1t as De");
  const names = adapter ? Object.fromEntries(Object.entries(adapter.functions).map(([role, node]) => [role, node.id.name])) : modern ? { Pt: "Mt", pt: "dt", zt: "Rt", Zt: "Zt", Wt: "Wt", Ft: "Nt", _t: "ht" } : {};
  const hashes = refreshed ? {
    Pt: "b76d3bda8f18aae34404a333c1163bc33f2b39687ec367397125d8eee2222f71",
    pt: "0e304ba255ca5cea6328237983b4327498b279f77f73a67a709ccab8ac44390b",
    zt: "bcbfb674bc7dd5257b801a81bd009e33b5cdbd6ef0b683ef09bbdb337dd56264",
    Zt: "76be548bc905df70ca4a4b0d09f86349babba99d0993bb9fba2d09fc2d98134a",
    Wt: "8db4ec118959af97c9517f42c0944d3c5d7856d74c32917100909c78b3006283",
    Ft: "904c707088dddd07b5944c60f397ab62238f572b5953d2309de6e947b7ece0cc",
    _t: "51df2f317479af04f4ae84f65c996ce8bfb2ef760448ff46ca04136fbaeaf6d1",
  } : latest ? {
    Pt: "f82928b7e9982c2426a77bbf6d339ac11550bb4f2f9182cd4488ec35bd312a8e",
    pt: "4387ab59f4236254d9e1cf6a8688040be1772a68ba6eae238db139c35c91f775",
    zt: "67942adeb0a62998603849c5e47f0b1bd83e2c53f019147d5ecb54d1a39eccbe",
    Zt: "384169b1726babc8c0f1190f011fb3ed1876f2ef7e34c3178f73dc6deda019a5",
    Wt: "d9c3a2115006dc782d60b03806979eb0e3d7fa0566328c374338061abaf5041d",
    Ft: "1c305d2090baa9c65ca0d5028d218d37b7957bc5f9c4b04f21cfa952b169aa8d",
    _t: "51df2f317479af04f4ae84f65c996ce8bfb2ef760448ff46ca04136fbaeaf6d1",
  } : modern ? {
    Pt: "80d87ca5e3a80fe5817a4b49d6a3c7ffbc2454bb10253fe8ef334928451702f4",
    pt: "91b8641e71f713d8fbccaa5e87edc0d9d5ff71f12ebf0a187157a20074de0abb",
    zt: "a4da0a27f39be4f2b328414a43a2d2dbe1972f257384ddf3eb32043432d27c14",
    Zt: "af22e292ae2eb90bc854194c49805d286974e73f818ca95672a74608f4417a12",
    Wt: "a4e2aeed27bb47acab1f6549fc857ff3b060d1c2f3dd152a909739a09f206f7b",
    Ft: "22cde6a55fa13100ea57b97925555ce09168e28dab644944b24f2de25ba5b71f",
    _t: "51df2f317479af04f4ae84f65c996ce8bfb2ef760448ff46ca04136fbaeaf6d1",
  } : {
    Pt: "9d2a520c88d3acd1a76c0fa835b2016589da69233a2d91ea7a26ca4d78ab5bad",
    pt: "92b34785ac3be41680a2544305bd8eb333cbee534ade6677f0087a071ee0710e",
    zt: "99014c730ad5cd5efc7db51dc14e996762e5a2346de7475ac2563ef2694856a2",
    Zt: "6060b6006b9bb0b7a067dcbc7eca5d5dbb745e756bad3c0e3e72cf1813e791dc",
    Wt: "8c98adce479b13b658d39459704889c0d04000d5ebc043c051cb91648eb5318c",
    Ft: "f0ba35f8eeec7d23b3d062e01788fb91c6d9bf377e6ef35f762f32b283d6593f",
    _t: "f9af6b03d57ab1caef3d8b8c4bcf1cb0978ec651a1a4c467779a180f60be9dce",
  };
  for (const [name, expected] of Object.entries(hashes)) {
    const node = functions.get(names[name] ?? name);
    if (!node || !adapter && hash(source.slice(node.start, node.end)) !== expected) throw Error(`Unsupported IDE directory-filter adapter: ${name}.`);
  }
  if (!adapter && modern) {
    const id = refreshed ? "26.1123.92249" : latest ? "26.1123" : "26.1120";
    const profile = reviewedHeader(id), graph = discoverHeader(source, catalogAdapter ?? reviewedCatalog(id));
    if (Object.entries(profile.bindings).some(([role, name]) => graph.bindings[role] !== name) || graph.query !== profile.query)
      throw Error("Unsupported exact IDE header bindings; structural adapter required.");
  }
  const imports = ast.body.filter(node => node.type === "ImportDeclaration");
  const main = adapter?.main ?? imports.find(node => node.specifiers.some(spec => spec.imported?.name === (latest ? "pR" : modern ? "NR" : "SF") && spec.local.name === (refreshed ? "te" : latest ? "F" : modern ? "we" : "De")));
  const react = adapter?.react ?? imports.find(node => node.specifiers.some(spec => spec.imported?.name === (refreshed ? "_rt" : latest ? "grt" : modern ? "Ant" : "Mtt") && spec.local.name === (refreshed ? "We" : latest ? "Xe" : modern ? "r" : "c")));
  const summary = adapter || imports.find(node => node.specifiers.some(spec => spec.imported?.name === (refreshed ? "t1t" : latest ? "e1t" : modern ? "DQt" : "$Zt") && spec.local.name === (refreshed ? "Ae" : latest ? "De" : "j")));
  if (!main || !react || !summary || !/^\.\/app-initial-[\w-]+\.js$/.test(main.source.value)) throw Error("Unsupported IDE directory-filter imports.");
  if (!directoryFilter && !pins) return startupChat ? addStartupChat(source, modern, main, react, latest, refreshed, adapter, navigationExport) : source;
  // Existing imports remain intact; only the row binding is renamed. Projects
  // are obtained from the same per-window native catalog as the IDE header.
  const rowLocal = adapter?.bindings.De ?? (refreshed ? "te" : latest ? "F" : modern ? "we" : "De");
  const rowImport = main.specifiers.find(spec => spec.local.name === rowLocal);
  const changes = [[rowImport.start, rowImport.end, `${rowImport.imported.name} as __cucDirectoryNativeRow`]];
  for (const name of ["Pt", "Zt", "pt", "Wt", "_t", "zt"]) {
    const node = functions.get(names[name] ?? name);
    let body = source.slice(node.start, node.end);
    const edits = [];
    if (!["Wt", "_t"].includes(name)) edits.push([node.id.start, node.id.end, `__cucDirectoryOriginal${name}`]);
    if (name === "_t") edits.push([node.body.start + 1, node.body.start + 1, `if(${node.params[0].name}.__cucPinned)return!0;`]);
    if (["pt", "Wt"].includes(name)) {
      const rows = [];
      visit(node, item => {
        if (item.type !== "ObjectExpression") return;
        const id = item.properties.find(p => p.key?.name === "conversationId"), host = item.properties.find(p => p.key?.name === "hostId");
        const row = id?.value?.object;
        if (id?.value?.type === "MemberExpression" && id.value.property.name === "conversationId" && row?.type === "MemberExpression" && row.property.name === "conversation" &&
            host?.value?.type === "MemberExpression" && host.value.property.name === "hostId" && source.slice(host.value.object.start, host.value.object.end) === source.slice(row.start, row.end)) rows.push({ row, host });
      });
      if (rows.length !== 1) throw Error("Unsupported IDE native row metadata structure.");
      const { row, host } = rows[0];
      edits.push([host.end, host.end, `,__cucDirectorySummary:${source.slice(row.start, row.end)}`]);
    }
    for (const [start, end, value] of edits.sort((a, b) => b[0] - a[0])) body = body.slice(0, start - node.start) + value + body.slice(end - node.start);
    changes.push([node.start, node.end, body]);
  }
  let result = source;
  for (const [start, end, replacement] of changes.sort((a, b) => b[0] - a[0])) result = result.slice(0, start) + replacement + result.slice(end);
  let injected = `
/* codex-ui-customizer:directory-filter:ide-header:v17 */
import{${[
    directoryFilter || startupChat ? "_yn as __cucDirectoryProjects" : null,
    pins ? "ben as __cucDirectoryPinsQuery,LCt as __cucDirectorySetPin,ICt as __cucDirectoryInitPins,gen as __cucDirectoryPinHost,FTn as __cucDirectoryBridge,nbn as __cucDirectoryStateQuery,obn as __cucDirectoryUpdateState,Pwn as __cucDirectoryAwaitRpc" : null,
  ].filter(Boolean).join(",")}}from ${JSON.stringify(main.source.value)};
var __cucDirectoryRuntime,__cucDirectoryPins,__cucDirectoryPersistedPins,__cucDirectoryPinRefresh;
function __cucDirectoryNoPinRefresh(){return ()=>{}}
function __cucDirectoryUsePins(){
 const scope=w(Fe),query=g(__cucDirectoryPinsQuery);
 const saved=C(__cucDirectoryStateQuery,__cucDirectoryPersistedPins.key);
 const persisted=c().useMemo(()=>__cucDirectoryPersistedPins.read(saved.data),[saved.data]);
 const native=__cucDirectoryBridge?.pinnedThreads!=null;
 const refreshed=c().useSyncExternalStore(native?__cucDirectoryNoPinRefresh:__cucDirectoryPinRefresh.subscribe,__cucDirectoryPinRefresh.getSnapshot);
 const hostFor=c().useCallback(id=>__cucDirectoryPinHost(scope.get,id),[scope]);
 const canChange=c().useCallback(row=>{if(!__cucDirectoryPersistedPins.validRow(row))return false;if(!native)return true;const host=hostFor(row.conversationId);return host==null?row.hostId==="local":host===row.hostId},[hostFor,native]);
 const set=c().useCallback(async(row,pinned)=>{
  if(!canChange(row))return false;
  if(native){
   if(!__cucDirectoryBridge?.pinnedThreads)return false;
   if(await __cucDirectorySetPin(scope,row.conversationId,pinned)!==true)return false;
   const confirmed=await __cucDirectoryAwaitRpc(__cucDirectoryBridge.pinnedThreads.list());
   return __cucDirectoryPins.isPinned(row,confirmed,hostFor)===pinned;
  }
  if(!__cucDirectoryBridge?.applicationState)return false;
  await __cucDirectoryUpdateState(scope,__cucDirectoryPersistedPins.key,value=>__cucDirectoryPersistedPins.update(value,row,pinned));
  const confirmed=await __cucDirectoryPinRefresh.refresh({afterPending:true});
  return __cucDirectoryPersistedPins.has(confirmed,row)===pinned;
 },[scope,canChange,native,hostFor]);
 const clear=c().useCallback(async()=>{
  if(native){
   const current=await __cucDirectoryAwaitRpc(__cucDirectoryBridge.pinnedThreads.list());
   const ids=new Set([...(current.threadIds??[]),...Object.values(current.threadIdsByHostId??{}).flat()]);
   for(const id of ids)if(await __cucDirectorySetPin(scope,id,false)!==true)return false;
   const confirmed=await __cucDirectoryAwaitRpc(__cucDirectoryBridge.pinnedThreads.list());
   return !(confirmed.threadIds?.length||Object.values(confirmed.threadIdsByHostId??{}).some(ids=>ids.length));
  }
  if(!__cucDirectoryBridge?.applicationState)return false;
  await __cucDirectoryUpdateState(scope,__cucDirectoryPersistedPins.key,__cucDirectoryPersistedPins.clear);
  const confirmed=await __cucDirectoryPinRefresh.refresh({afterPending:true});
  return __cucDirectoryPersistedPins.read(confirmed).data?.threadIds.length===0;
 },[scope,native]);
 const display=refreshed.data||refreshed.error?refreshed:saved.isPending||saved.isLoading||saved.isError?{error:saved.isError}:persisted;
 return{data:native?query.data:display.data,error:native?query.isError:display.error,hostFor,canChange,set,clear};
}
function __cucDirectoryGet(){
 if(!__cucDirectoryRuntime){
  __cucDirectoryInitPins();
  __cucDirectoryPersistedPins=(__CUC_PERSIST_FACTORY__)();
  __cucDirectoryPinRefresh=(__CUC_REFRESH_FACTORY__)({read:async()=>(await __cucDirectoryAwaitRpc(__cucDirectoryBridge.applicationState.read(__cucDirectoryPersistedPins.key))).value,decode:__cucDirectoryPersistedPins.read,window,document});
  let storage;try{storage=window.localStorage}catch{}
  __cucDirectoryPins=(__CUC_PINS_FACTORY__)(c(),y().jsx,__cucDirectoryUsePins,document.documentElement.lang.startsWith("ja"));
  __cucDirectoryRuntime=(__CUC_SCOPE_FACTORY__)(c(),y().jsx,${directoryFilter ? "()=>g(__cucDirectoryProjects)" : "()=>({})"},storage,window,document.documentElement.lang,__cucDirectoryPins,{directoryFilter:${directoryFilter}});
 }
 return __cucDirectoryRuntime;
}
function Pt(items){return __cucDirectoryGet().useMerged(__cucDirectoryOriginalPt(items))}
function __cucDirectoryCurrentPin(){
 const location=d(),match=n("/local/:conversationId"),scope=w(Fe);
 const confirmedHost=c().useRef(null);
 const id=match?.params?.conversationId;
 if(!id){confirmedHost.current=null;return null;}
 const conversationId=F(id),explicitHost=new URLSearchParams(location.search??"").get("hostId"),identity=JSON.stringify([conversationId,explicitHost]);
 const resolvedHost=explicitHost??__cucDirectoryPinHost(scope.get,conversationId);
 if(confirmedHost.current?.identity!==identity)confirmedHost.current={identity,hostId:resolvedHost??"local"};
 else if(resolvedHost!=null)confirmedHost.current.hostId=resolvedHost;
 const hostId=confirmedHost.current.hostId;
 return y().jsx(__cucDirectoryCurrentSavedPin,{conversationId,hostId},JSON.stringify([hostId,conversationId]));
}
function __cucDirectoryCurrentSavedPin({conversationId,hostId}){
 const current=C(j,{threadId:conversationId,hostId}),confirmedRow=c().useRef(null),summary=current?.summary;
 if(summary?.conversationId&&(summary.hostId==null||summary.hostId===hostId))confirmedRow.current={...summary,hostId};
 const row=confirmedRow.current;
 __cucDirectoryGet();
 return row?.conversationId?y().jsx("span",{"data-cuc-header-pin":row.conversationId,className:"no-drag",children:y().jsx(__cucDirectoryPins.Button,{row,header:true})}):null;
}
function Zt(props){const home=qe(d().pathname);__cucDirectoryGet();return y().jsx(__cucDirectoryOriginalZt,{...props,trailing:y().jsxs("div",{className:"no-drag",style:{display:"flex",alignItems:"center",gap:"4px"},children:[props.trailing,home?y().jsx(__cucDirectoryGet().Toolbar,{}):y().jsx(__cucDirectoryCurrentPin,{})]})})}
function zt(props){const home=qe(d().pathname);return y().jsxs("div",{style:{minWidth:0},children:[home?null:y().jsx("div",{style:{display:"flex",justifyContent:"flex-end",padding:"4px 8px"},children:y().jsx(__cucDirectoryGet().Toolbar,{})}),y().jsx(__cucDirectoryOriginalzt,props)]})}
function pt(props){return props.mergedTasks.length?y().jsx(__cucDirectoryOriginalpt,props):y().jsx(__cucDirectoryGet().Empty,{})}
function De({__cucDirectorySummary:row,...props}){
 const suffix=__cucDirectoryGet().useFolderSuffix(row,props.titleSuffix);
 return y().jsxs("div",{"data-cuc-pin-row":row?.conversationId,style:{display:"flex",alignItems:"center",minWidth:0,width:"100%"},children:[y().jsx("div",{style:{flex:1,minWidth:0,overflow:"hidden"},children:y().jsx(__cucDirectoryNativeRow,{...props,titleSuffix:suffix})}),y().jsx(__cucDirectoryPins.Button,{row})]});
}
`;
  if (!pins) {
    const injectedAst = acorn.parse(injected, { ecmaVersion: "latest", sourceType: "module" });
    const removals = new Set(["__cucDirectoryNoPinRefresh", "__cucDirectoryUsePins", "__cucDirectoryCurrentPin", "__cucDirectoryCurrentSavedPin"]);
    const edits = [];
    for (const node of injectedAst.body) {
      if (node.type !== "FunctionDeclaration") continue;
      if (removals.has(node.id.name)) edits.push([node.start, node.end, ""]);
      if (node.id.name === "__cucDirectoryGet") edits.push([node.start, node.end, `
function __cucDirectoryGet(){
 if(!__cucDirectoryRuntime){
  let storage;try{storage=window.localStorage}catch{}
  __cucDirectoryPins={useOrdered:items=>items,Button:()=>null,Menu:()=>null};
  __cucDirectoryRuntime=(__CUC_SCOPE_FACTORY__)(c(),y().jsx,()=>g(__cucDirectoryProjects),storage,window,document.documentElement.lang,__cucDirectoryPins);
 }
 return __cucDirectoryRuntime;
}`]);
    }
    for (const [start, end, replacement] of edits.sort((a, b) => b[0] - a[0])) injected = injected.slice(0, start) + replacement + injected.slice(end);
    injected = injected.replace("y().jsx(__cucDirectoryCurrentPin,{})", "null");
    injected = injected.replace("var __cucDirectoryRuntime,__cucDirectoryPins,__cucDirectoryPersistedPins,__cucDirectoryPinRefresh;",
      "var __cucDirectoryRuntime,__cucDirectoryPins;");
  }
  if (modern) {
    // Rename only the adapter template. Serialized factories have independent
    // lexical scopes and must never be rewritten with minified native names.
    const bindings = adapter ? { ...adapter.bindings, _yn: adapter.exports.projects, ben: adapter.exports.pins, LCt: adapter.exports.set, ICt: adapter.exports.init,
      gen: adapter.exports.host, FTn: adapter.exports.bridge, nbn: adapter.exports.state, obn: adapter.exports.update, Pwn: adapter.exports.rpc } : refreshed ? { Pt: "Mt", pt: "dt", zt: "Rt", De: "te", c: "We", y: "J", w: "Fe", Fe: "M", g: "Le", C: "K", d: "et", n: "tt", F: "ve", qe: "ee", j: "Ae",
      _yn: "tOn", ben: "iln", LCt: "jJ", ICt: "rln", gen: "eln", FTn: "vFn", nbn: "zOn", obn: "UOn", Pwn: "mPn" } : latest ? { Pt: "Mt", pt: "dt", zt: "Rt", De: "F", c: "Xe", y: "W", w: "Fe", Fe: "o", g: "ze", C: "q", d: "$e", n: "et", F: "le", qe: "a", j: "De",
      _yn: "YDn", ben: "eln", LCt: "jJ", ICt: "$cn", gen: "Xcn", FTn: "fFn", nbn: "NOn", obn: "LOn", Pwn: "cPn" } : { Pt: "Mt", pt: "dt", zt: "Rt", De: "we", c: "r", y: "d", w: "x", Fe: "q", g: "k", C: "S", d: "p", n: "s", F: "N", qe: "be",
      _yn: "JEn", ben: "ncn", LCt: "FJ", ICt: "tcn", gen: "Qsn", FTn: "fPn", nbn: "MDn", obn: "IDn", Pwn: "cNn" };
    let nativeAliases = "";
    if (adapter) {
      const roles = ["c", "y", "w", "Fe", "g", "C", "d", "n", "F", "qe", "j"];
      // Live getters avoid capturing native variables that have a common name
      // such as scope/location/props inside one of our injected functions.
      nativeAliases = `\nvar __cucDirectoryNativeBindings={${roles.map(role => `get ${role}(){return ${bindings[role]}}`).join(",")}};\n`;
      for (const role of roles) bindings[role] = `__cucDirectoryNativeBindings.${role}`;
    }
    const edits = [];
    for (const token of acorn.tokenizer(injected, { ecmaVersion: "latest", sourceType: "module" })) {
      if (token.type.label === "name" && Object.hasOwn(bindings, token.value)) edits.push([token.start, token.end, bindings[token.value]]);
    }
    for (const [start, end, replacement] of edits.reverse()) injected = injected.slice(0, start) + replacement + injected.slice(end);
    injected = nativeAliases + injected;
  }
  injected = injected.replace("__CUC_PERSIST_FACTORY__", createPersistentPinState.toString())
    .replace("__CUC_REFRESH_FACTORY__", createPinRefresh.toString())
    .replace("__CUC_PINS_FACTORY__", createConversationPins.toString())
    .replace("__CUC_SCOPE_FACTORY__", createHeaderDirectoryFilter.toString());
  result += injected;
  acorn.parse(result, { ecmaVersion: "latest", sourceType: "module" });
  return startupChat ? addStartupChat(result, modern, main, react, latest, refreshed, adapter, navigationExport) : result;
}

function addStartupChat(source, modern, main, react, latest, refreshed, adapter, navigationExport) {
  // The additional router/query bindings have been reviewed for this layout.
  if (!modern) throw Error("Unsupported IDE startup-chat adapter.");
  const ast = acorn.parse(source, { ecmaVersion: "latest", sourceType: "module" });
  const headerName = adapter?.bindings.Zt ?? "Zt";
  const header = ast.body.find(node => node.type === "FunctionDeclaration" && node.id.name === headerName);
  if (!header || !adapter && !source.includes(refreshed ? "Ea as ce" : latest ? "Ea as ue" : "Ta as te")) throw Error("Unsupported IDE startup-chat header/query.");
  const original = source.slice(header.start, header.id.start) + "__cucStartupOriginalHeader" + source.slice(header.id.end, header.end);
  let result = source.slice(0, header.start) + original + source.slice(header.end);
  const originalItems = ast.body.some(node => node.type === "FunctionDeclaration" && node.id.name === "__cucDirectoryOriginalPt");
  if (adapter) result += `\nvar __cucStartupNative={get location(){return ${adapter.bindings.d}},get projects(){return ${adapter.bindings.g}},get query(){return ${adapter.query}},get react(){return ${adapter.bindings.c}},get jsx(){return ${adapter.bindings.y}},get items(){return ${originalItems ? "__cucDirectoryOriginalPt" : adapter.bindings.Pt}}};\n`;
  result += `
/* codex-ui-customizer:directory-filter:startup-chat:v1 */
import{${navigationExport ?? adapter?.navigation ?? (latest ? "cz" : "DR")} as __cucStartupNavigate}from ${JSON.stringify(react.source.value)};
import{${adapter?.exports.projects ?? (refreshed ? "tOn" : latest ? "YDn" : "JEn")} as __cucStartupProjects}from ${JSON.stringify(main.source.value)};
var __cucStartupChat=(${createStartupChat.toString()})(document,window${adapter?.itemsId ? `,${JSON.stringify(adapter.itemsId)}` : ""});
function ${headerName}(props){
 const location=${adapter ? "__cucStartupNative.location" : refreshed ? "et" : latest ? "$e" : "p"}(),navigate=__cucStartupNavigate(),projects=${adapter ? "__cucStartupNative.projects" : refreshed ? "Le" : latest ? "ze" : "k"}(__cucStartupProjects),query=${adapter ? "__cucStartupNative.query" : refreshed ? "ce" : latest ? "ue" : "te"}();
 const items=${adapter ? "__cucStartupNative.items" : originalItems ? "__cucDirectoryOriginalPt" : "Mt"}(${adapter?.itemsId ? "undefined,query.data??[],null" : "query.data??[]"});
 ${adapter ? "__cucStartupNative.react" : refreshed ? "We" : latest ? "Xe" : "r"}().useEffect(()=>{__cucStartupChat.update({location,navigate,projects,query,items})},[location,navigate,projects,query.data,query.isSuccess,query.isFetching,query.isError,items]);
 return ${adapter ? "__cucStartupNative.jsx" : refreshed ? "J" : latest ? "W" : "d"}().jsx(__cucStartupOriginalHeader,props);
}
`;
  acorn.parse(result, { ecmaVersion: "latest", sourceType: "module" });
  return result;
}

function transformStartupHeader(source, adapter, navigationExport) {
  if (source.includes("__cucStartup") || source.includes("codex-ui-customizer:directory-filter")) throw Error("Unrecognized startup-chat header patch.");
  return addStartupChat(source, true, adapter.main, adapter.react, false, false, adapter, navigationExport);
}

module.exports = { createHeaderDirectoryFilter, transformHeader, transformStartupHeader };
