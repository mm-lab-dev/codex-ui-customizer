const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { pathToFileURL } = require("node:url");
const { parse, factories } = require("../src/webview/rspack-modules");
const { fingerprint } = require("../src/compatibility/structural-match");
const { transformRspackHistory } = require("../src/features/history/adapters/rspack-history");
const { discoverWebview } = require("../src/webview/webview-layout");
const { discoverRspackHistoryFiles, verifyRspackHistoryModules } = require("../src/features/history/adapters/rspack-history");
const [browser, extensionRoot, outputDirectory] = process.argv.slice(2);
const mode = process.argv[5] ?? "combined";
if (!["combined", "startup-only", "startup-off", "highlight-off"].includes(mode)) throw Error("Unknown history verification mode.");
if (!outputDirectory)
  throw Error(
    "Usage: node scripts/verify-rspack-history-browser.cjs <chromium | --prepare-only> <original-codex-extension> <repository-output-directory>",
  );
const repository = path.resolve(__dirname, "..");
const output = path.resolve(outputDirectory);
if (!output.startsWith(repository + path.sep)) throw Error("Browser output must stay within the repository.");
fs.mkdirSync(output, { recursive: true });
for (const name of ["react", "react-dom"])
  fs.copyFileSync(
    path.resolve(".tmp/directory-browser/node_modules", name, "umd", name + ".development.js"),
    path.join(output, name + ".js"),
  );

async function main() {
  const paths = await discoverRspackHistoryFiles(await discoverWebview(path.resolve(extensionRoot)));
  const resolution = await verifyRspackHistoryModules(paths, { startupChat: true });
  const workspaceId = resolution.modules.workspace.id;
  const nativeExport = (role, name) => resolution.modules[role].exports[resolution.profile.exports[name]];
  for (const sourceFile of paths.history) {
    const name = path.basename(sourceFile, ".js");
    const original = fs.readFileSync(sourceFile, "utf8");
    const dynamicSearch = resolution.profile.id === "atom-snapshot-v3";
    const latest = dynamicSearch || resolution.profile.id === "atom-snapshot-v2";
    const originalFactory = factories(parse(original)).find((node) => (node.key.name ?? node.key.value) === resolution.modules.history.id).value;
    const originalInline = originalFactory.body.body.find(
      (node) =>
        node.type === "FunctionDeclaration" &&
        original.slice(node.start, node.end).includes("header.recentTasks.seeAll"),
    );
    const source = transformRspackHistory(original, { history: mode !== "startup-only", startup: mode !== "startup-off", startupHighlight: mode !== "highlight-off", resolution });
    const factory = factories(parse(source)).find((node) => (node.key.name ?? node.key.value) === resolution.modules.history.id).value;
    const at = (node) => source.slice(node.start, node.end);
    const functions = factory.body.body.filter((node) => node.type === "FunctionDeclaration");
    const atomSnapshot = functions.some((node) => node.id.name === "__cucRspackStartupQuery");
    const nativePopup = functions.find((node) => node.id.name === "__cucRspackNativePopup");
    const nativeHeader = functions.find((node) => node.id.name === "__cucRspackNativeHeader");
    const startup = functions.find((node) => node.id.name === "__cucRspackStartupHeader");
    const inline = functions.find((node) => at(node).includes("header.recentTasks.seeAll"));
    const header = functions.find((node) => at(node).includes("__cucRspackHeaderWithWorkspace,props"));
    const popup = functions.find(
      (node) => !node.id.name.startsWith("__cuc") && at(node).includes("__cucRspackGet().Popup"),
    );
    const popupGlobals = fingerprint(nativePopup).globals.filter((name) => !name.startsWith("__cuc"));
    const rowName = popupGlobals.at(-1);
    const nativeRow = factory.body.body
      .flatMap((node) => node.declarations ?? [])
      .find((node) => node.id.name === rowName);
    const wrappedItems = functions.find((node) => at(node).includes("useMerged(__cucRspackNativeItems"));
    const aliases = new Map();
    function bind(node, values, omitted = []) {
      const globals = fingerprint(node).globals.filter((name) => !name.startsWith("__cuc") && !omitted.includes(name));
      if (globals.length !== values.length)
        throw Error("Unexpected native bindings for " + (node.id?.name ?? rowName) + ": " + globals);
      globals.forEach((name, index) => aliases.set(name, values[index]));
    }
    bind(
      nativePopup,
      [
        "compiler",
        "intl",
        "callbacks",
        "router",
        "react",
        "keyFor",
        "titleSignal",
        "scope",
        "matcher",
        ...(dynamicSearch ? [] : ["empty"]),
        "jsx",
        "empty",
        "dropdown",
        "search",
      ],
      [wrappedItems.id.name, rowName],
    );
    bind(
      originalInline,
      [
        "compiler",
        "callbacks",
        "router",
        "flatKeys",
        "progressSignal",
        "scope",
        "cancelHook",
        "itemKey",
        "dedupe",
        "localRow",
        "dateLabel",
        "jsx",
        "pendingRow",
        "pendingStart",
        "viewAll",
        "message",
      ],
      [inline.id.name],
    );
    bind(
      nativeHeader,
      [
        "compiler",
        "router",
        "newTask",
        "routeCheck",
        "queryHook",
        "headerEnv",
        ...(latest ? [] : ["classnames"]),
        "heading",
        "jsx",
        "backButton",
        "buttonModule",
        "viewAll",
        "historyTrigger",
        "trailing",
        "headerSettings",
      ],
      [wrappedItems.id.name, inline.id.name],
    );
    if (startup) bind(startup, ["router", "queryHook", "react", "jsx"], [wrappedItems.id.name]);
    bind(nativeRow.init.arguments[0], [
      "compiler",
      "pinAtom",
      "scope",
      "cancelHook",
      "pendingStart",
      "jsx",
      "pendingActivation",
      "pendingRow",
      "dateLabel",
      "localRow",
    ]);
    const nativeSearch = dynamicSearch ? functions.find(node => at(node).includes(".useId)()")) : null;
    if (nativeSearch) {
      bind(nativeSearch, ["compiler", "intl", "react", "buttonModule", "dynamicIcon", "asset", "legacyIcon", "jsx", "dropdown"], [nativeSearch.id.name]);
      aliases.delete(nativeSearch.id.name);
    }
    const pieces = factory.body.body.filter(
      (node) =>
        node.id?.name.startsWith("__cuc") ||
        [inline, header, popup, wrappedItems, nativeSearch].includes(node) ||
        node.declarations?.some((item) => item.id.name.startsWith("__cuc")),
    );
    const html = `<!doctype html><html lang="en"><meta charset="utf-8">
<style>body{margin:0;padding:18px;background:#18191a;color:#d6d6d6;font:13px Arial;--vscode-dropdown-border:#555;--vscode-textLink-foreground:#75beff}#root{width:430px}button{font:inherit;color:inherit;background:transparent;border:0;cursor:pointer}a,button{outline-offset:2px}[data-native-row]{height:30px;display:flex;align-items:center;gap:12px;justify-content:space-between;width:100%;text-align:left;padding:0 8px}.no-drag{flex-shrink:0}input{margin:10px 0;width:95%;padding:8px;background:#222;color:#ddd}#result{white-space:pre-wrap;margin-top:24px}</style>
<div id="root"></div><pre id="result">pending</pre><script src="./react.js"></script><script src="./react-dom.js"></script><script>
const vscode=typeof acquireVsCodeApi==="function"?acquireVsCodeApi():null;
const report=message=>{document.getElementById("result").textContent=message;vscode?.postMessage({message})};
const errors=[];console.error=(...args)=>errors.push(args.join(" "));
window.addEventListener("error",event=>report("FAIL: "+event.message));
const check=(condition,message)=>{if(!condition)throw Error(message)};
const jsxFn=(type,props,key)=>React.createElement(type,{...props,key:key??Object.getOwnPropertyDescriptor(props,"key")?.value});
const jsxsFn=(type,{children,...props},key)=>React.createElement(type,{...props,key:key??props.key},...children);
const jsx={jsx:jsxFn,jsxs:jsxsFn,Fragment:React.Fragment},react=React;
const compiler={c:size=>React.useMemo(()=>Array(size).fill(Symbol.for("react.memo_cache_sentinel")),[])};
const intl={A:()=>({formatMessage:value=>value.defaultMessage}),w:()=>({formatMessage:value=>value.defaultMessage}),s:()=>null},callbacks={p8:()=>null},empty=()=>null;
callbacks.p=callbacks.p8;empty.W=empty;
const projects={work:{rootPaths:["C:/work"]}},projectSignal={},progressSignal={},titleSignal={},pinAtom={u:{}};
const records=[
 {hostId:"local",conversationId:"one",cwd:"C:/Work",title:"Release checklist",recencyAt:5},
 {hostId:"remote",conversationId:"one",cwd:"C:/Work",title:"Remote checklist",recencyAt:90},
 {hostId:"local",conversationId:"other",cwd:"C:/other",title:"Other project",recencyAt:100},
 {hostId:"local",conversationId:"nested",cwd:"C:/work/sub",title:"Nested project",recencyAt:25}
];
const keyFor=row=>({hostId:row.hostId,threadId:row.conversationId});
const items=rows=>React.useMemo(()=>rows.map(conversation=>({kind:"local",key:JSON.stringify(keyFor(conversation)),at:conversation.recencyAt,conversation})),[rows]);
const scope={
 Ul:signal=>{check(signal===projectSignal,"Workspace export");return projects},
 _U:(signal,keys)=>signal===progressSignal?[]:keys.map(key=>({...key,title:records.find(row=>row.hostId===key.hostId&&row.conversationId===key.threadId)?.title})),
 gh:()=>()=>{}
};
scope.y=scope.Ul;scope._=scope._U;scope.g=scope.gh;
${resolution.modules.scope.exports.map((name, i) => `scope[${JSON.stringify(name)}]=scope[${JSON.stringify(resolution.profile.roles.scope.exports[i])}];`).join("\n")}
const load=id=>{check(id===${JSON.stringify(workspaceId)},"Workspace module");return {[${JSON.stringify(nativeExport("workspace", "projects"))}]:projectSignal}};load.m={};
const matcher={o:(title,term)=>title?.toLowerCase().includes(term)};
const dropdown={ms:{Section:"section"},m:{Section:"section"},z:({trailingContent,...props})=>jsxsFn("div",{children:[jsxFn("input",{...props,onInput:props.onChange,onChange:()=>{}}),trailingContent]})};
const dynamicIcon={b:empty},asset={Q:null},legacyIcon={A:empty};
const search=({searchQuery,onQueryChange})=>jsxFn("input",{id:"recent-tasks-search",value:searchQuery,onChange:()=>{},onInput:event=>onQueryChange(event.target.value)});
const flatKeys=item=>[keyFor(item.conversation)],itemKey=item=>item.key;
const dedupe=()=>entries=>[...new Map(entries.map(entry=>[entry.key,entry])).values()];
const cancelHook={xi:()=>({cancelPendingWorktree:()=>{}})},pendingStart={Y:empty},pendingRow={C:empty},pendingActivation={r:()=>{}},dateLabel={A:empty};
cancelHook.x=cancelHook.xi;pendingActivation.a=pendingActivation.r;
let clicks=0,closed=0,currentRoute={pathname:"/",search:""},query=${JSON.stringify(atomSnapshot ? { isFetched: false, isLoading: true, isFetching: true } : { isSuccess: false, isFetching: true })},navigated=[];
query.data=records;
const localRow={h:({conversationId,hostId,onClick})=>jsxFn("div",{"data-native-row":"",onClick:()=>{clicks++;onClick?.()},children:[
 jsxFn("span",{className:"truncate",children:records.find(row=>row.conversationId===conversationId&&row.hostId===hostId)?.title},"title")
]})};
const routeCheck={n:pathname=>pathname==="/"},headerEnv={U:null},classnames={A:(...parts)=>parts.filter(Boolean).join(" ")},heading=()=>jsxFn("span",{children:"Chats"}),backButton=empty,buttonModule={$:props=>jsxFn("button",props)},trailing={t:empty},headerSettings={B:empty},viewAll=()=>{},message=${dynamicSearch ? "intl" : "{A:empty}"},newTask=()=>{};
routeCheck[${JSON.stringify(nativeExport("routes", "isHome"))}]=routeCheck.n;
let setPopupOpen,popupComponent;
function historyTrigger(){const[open,setOpen]=React.useState(false);setPopupOpen=setOpen;return open?ReactDOM.createPortal(jsxFn(popupComponent,{localConversations:records,onClose:()=>closed++}),document.body):null}
const router={zy:()=>currentRoute,RQ:()=>currentRoute.pathname.startsWith("/local/")?{params:{conversationId:currentRoute.pathname.split("/").pop()}}:null,Zp:()=>navigate};
router.YW=router.zy;router.Sq=router.RQ;router.Ic=router.Zp;
router[${JSON.stringify(nativeExport("router", "location"))}]=router.zy;
router[${JSON.stringify(nativeExport("router", "match"))}]=router.RQ;
router[${JSON.stringify(nativeExport("router", "navigate"))}]=router.Zp;
const queryHook={H:()=>query};
queryHook[${JSON.stringify(nativeExport("query", "conversations"))}]=queryHook.H;
const navigate=(pathname,options)=>{navigated.push({pathname,options});currentRoute={pathname,search:""};render()};
const mockValues={dynamicIcon,asset,legacyIcon,compiler,intl,callbacks,router,react,keyFor,titleSignal,scope,matcher,empty,jsx,dropdown,search,flatKeys,progressSignal,cancelHook,itemKey,dedupe,localRow,dateLabel,pendingRow,pendingStart,viewAll,message,newTask,routeCheck,queryHook,headerEnv,classnames,heading,backButton,buttonModule,historyTrigger,trailing,headerSettings,pinAtom,pendingActivation};
${[...aliases].map(([name, value]) => "var " + name + "=mockValues." + value + ";").join("\n")}
const ${factory.params[2].name}=load;
${pieces.map(at).join("\n")}
let ${rowName}=${at(nativeRow.init)};
__cucRspackNativeItems=items;
popupComponent=${popup.id.name};
const app=ReactDOM.createRoot(document.getElementById("root"));
const render=()=>ReactDOM.flushSync(()=>app.render(jsxFn(React.StrictMode,{children:jsxFn(${header.id.name},{})})));
const wait=(ms=40)=>new Promise(resolve=>setTimeout(resolve,ms));
const pin=(host,id)=>[...document.querySelectorAll("[data-cuc-history-row]")].find(row=>row.dataset.cucHistoryKey===JSON.stringify([host,id]))?.querySelector("[data-cuc-pin-control]");
function hasBlueBar(row){
 const bar=row.querySelector("[data-cuc-startup-icon]");
 return bar && !bar.textContent && bar.title && bar.offsetWidth===3 && bar.offsetHeight===16 && getComputedStyle(bar).backgroundColor==="rgb(55, 148, 255)";
}
function checkFolders(root){
 const rows=root.querySelectorAll("[data-cuc-history-row]");
 check(rows.length===(root===document?3:records.length),"Home preview or full popup count in all mode");
 for(const row of rows){
  const record=records.find(item=>row.dataset.cucHistoryKey===JSON.stringify([item.hostId,item.conversationId]));
  const folder=row.querySelector("[data-cuc-folder]");
  const host=record.hostId==="local"?"":record.hostId+": ";
  check(folder?.offsetWidth>0&&folder.title===host+record.cwd&&folder.textContent===host+record.cwd.split("/").pop(),"Visible folder for "+record.title);
 }
}
async function verify(){
 ${mode === "highlight-off" ? `
 localStorage.clear();render();load.m[${JSON.stringify(workspaceId)}]=()=>{};
 query={data:records,isFetched:true,isLoading:false,isSuccess:true,isFetching:false};render();await wait(400);
 check(navigated.length===1&&navigated[0].pathname==="/local/nested","Startup still navigates with highlight disabled");
 ReactDOM.flushSync(()=>setPopupOpen(true));await wait();
 check(!document.querySelector('[data-cuc-startup-icon]')&&!document.querySelector('[data-cuc-startup-row="true"]'),"Disabled highlight has no marker");
 check([...document.querySelectorAll('[data-cuc-history-row] .truncate')].every(node=>getComputedStyle(node).fontWeight!=="600"),"Disabled highlight has no bold title");
 check(document.querySelector('[data-cuc-pin-control]')&&document.querySelector('[data-cuc-directory-scope]'),"Other features remain available");
 check(errors.length===0,errors.join(" | "));return;
 ` : ""}
 ${mode === "startup-only" ? `
 localStorage.clear();render();load.m[${JSON.stringify(workspaceId)}]=()=>{};
 query={data:records,isFetched:true,isLoading:false,isSuccess:true,isFetching:false};render();await wait(400);
 check(navigated.length===1&&navigated[0].pathname==="/local/nested","Startup-only navigation");
 check(!document.querySelector('[data-cuc-pin-control]')&&!document.querySelector('[data-cuc-directory-scope]'),"No disabled controls");
 ReactDOM.flushSync(()=>setPopupOpen(true));await wait();
 const onlyMarked=document.querySelector('[data-cuc-history-popup] [data-cuc-startup-row="true"]');
 check(onlyMarked?.dataset.cucHistoryKey===JSON.stringify(["local","nested"]),"Startup-only popup marker");
 check(hasBlueBar(onlyMarked)&&getComputedStyle(onlyMarked.querySelector('.truncate')).fontWeight==="600","Startup-only blue bar and bold title");
 check(errors.length===0,errors.join(" | "));return;
 ` : mode === "startup-off" ? `
 localStorage.clear();render();load.m[${JSON.stringify(workspaceId)}]=()=>{};
 query={data:records,isFetched:true,isLoading:false,isSuccess:true,isFetching:false};render();await wait(400);
 ReactDOM.flushSync(()=>setPopupOpen(true));await wait();
 check(!document.querySelector('[data-cuc-startup-icon]')&&!document.querySelector('[data-cuc-startup-row="true"]'),"Disabled startup has no marker");
 check(document.querySelector('[data-cuc-pin-control]')&&document.querySelector('[data-cuc-directory-scope]'),"Other features remain available");
 check(!navigated.length&&errors.length===0,"Disabled startup does not navigate or log errors");return;
 ` : ""}
 localStorage.clear();render();await wait();
 check(document.querySelector('[data-cuc-scope="directory"]').disabled,"No workspace fallback");
 load.m[${JSON.stringify(workspaceId)}]=()=>{};render();await wait(280);
 check(!navigated.length,"Startup while loading");
 const controls=document.querySelector("[data-cuc-directory-scope]");
 check(controls&&controls.textContent==="allcwd","Original compact all/cwd");
 check(controls.style.borderRadius==="5px"&&controls.style.fontSize==="12px","Original segmented styling");
 check(!!pin("local","one")&&!pin("local","other"),"Home filtering and pins");
 const marked=()=>[...document.querySelectorAll('[data-cuc-startup-row="true"]')];
 check(marked().length===1&&marked()[0].dataset.cucHistoryKey===JSON.stringify(["local","nested"]),"Latest workspace candidate in home list");
 check(hasBlueBar(marked()[0]),"Startup blue bar");
 check(getComputedStyle(marked()[0].querySelector('.truncate')).fontWeight==="600","Startup title bold");
 check(pin("local","one").querySelector("svg")&&!document.querySelector("[data-cuc-history-pin]"),"Original pin SVG");
 check(getComputedStyle(pin("local","one")).opacity==="0","Unpinned hover behavior");
 document.querySelector('[data-cuc-scope="all"]').click();await wait();
 checkFolders(document);
 ReactDOM.flushSync(()=>setPopupOpen(true));await wait();
 checkFolders(document.querySelector("[data-cuc-history-popup]"));
 check(document.querySelectorAll('[data-cuc-history-popup] [data-cuc-startup-row="true"]').length===1&&marked().every(row=>row.dataset.cucHistoryKey===JSON.stringify(["local","nested"])),"Same startup candidate in popup");
 check(document.querySelectorAll("[data-cuc-directory-scope]").length===1,"Home toolbar placement");
 pin("remote","one").click();await wait();
 check(pin("remote","one").getAttribute("aria-pressed")==="true"&&!clicks&&!closed,"Host-aware pin action");
 check(getComputedStyle(pin("remote","one")).opacity==="1","Pinned icon visible");
 const field=document.querySelector("[data-cuc-history-popup] input");
 ${dynamicSearch ? 'check(field.id && field.id!=="recent-tasks-search","Native generated search ID");' : ""}
 Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(field,"Nested");
 field.dispatchEvent(new Event("input",{bubbles:true}));await wait();
 check(document.querySelectorAll("[data-cuc-history-popup] [data-cuc-history-row]").length===1,"Native search");
 ReactDOM.flushSync(()=>setPopupOpen(false));
 document.querySelector('[data-cuc-scope="directory"]').click();await wait();
 check(!document.querySelector("[data-cuc-folder]")&&!pin("local","other")&&pin("local","nested"),"cwd hides folders and outside rows");
 document.querySelector('[data-cuc-scope="all"]').click();await wait();
 checkFolders(document);
 document.querySelector('[data-cuc-scope="directory"]').click();await wait();
 query={...query,...${JSON.stringify(atomSnapshot ? { isFetched: true, isLoading: false, isFetching: false } : { isSuccess: true, isFetching: false })}};render();await wait(400);
 check(navigated.length===1&&navigated[0].pathname==="/local/nested","Startup navigation");
 check(document.querySelector('[data-cuc-pin-header="true"]'),"Current conversation header pin");
 ReactDOM.flushSync(()=>setPopupOpen(true));await wait();
 check(document.querySelector("[data-cuc-history-popup] [data-cuc-directory-scope]"),"Conversation popup toolbar placement");
 document.querySelector("[data-cuc-pin-more]").click();await wait();
 document.querySelector("[data-cuc-pin-menu-item]").click();await wait();
 const confirm=[...document.querySelectorAll("[data-cuc-pin-menu] button")].find(button=>button.textContent==="Unpin all chats");
 check(confirm,"Original clear-pins confirmation");confirm.click();await wait();
 check(localStorage.getItem("codex-ui-customizer.history-popup.v1.pins")==="[]","Clear all stored pins");
 const currentSearch=document.querySelector("[data-cuc-history-popup] input");
 Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(currentSearch,"");
 currentSearch.dispatchEvent(new Event("input",{bubbles:true}));await wait();
 records[0]={...records[0],recencyAt:200};query={...query,data:[...records]};render();await wait();
 check(marked().length>0&&marked().every(row=>row.dataset.cucHistoryKey===JSON.stringify(["local","one"])),"Marker follows newer activity after navigation");
 check(navigated.length===1,"Marker updates do not navigate again");
 check(errors.length===0,errors.join(" | "));
}
verify().then(()=>report("PASS (${mode}): original controls, startup marker, bold title, filtering, search and navigation")).catch(error=>report("FAIL: "+error.stack));
</script></html>`;
    const file = path.join(output, name + ".html");
    fs.writeFileSync(file, html);
    if (browser === "--prepare-only") {
      console.log(file);
      continue;
    }
    const result = spawnSync(
      browser,
      [
        "--headless",
        "--disable-gpu",
        "--no-first-run",
        "--disable-crash-reporter",
        "--allow-file-access-from-files",
        "--virtual-time-budget=12000",
        "--user-data-dir=" + path.join(output, "profile-" + name),
        "--dump-dom",
        pathToFileURL(file).href,
      ],
      { encoding: "utf8", timeout: 45000, env: { ...process.env, TEMP: output, TMP: output } },
    );
    const message = result.stdout?.match(/<pre id="result">([\s\S]*?)<\/pre>/)?.[1];
    console.log(name, message ?? result.error ?? result.stderr);
    if (result.status !== 0 || !message?.startsWith("PASS")) process.exitCode = 1;
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
