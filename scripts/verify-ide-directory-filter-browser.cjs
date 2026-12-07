"use strict";

// Execute the actual reviewed IDE header, preview, history/search and memoized
// item renderer. Only imported host services, icons and the low-level row are
// substituted. This catches accidentally targeting the desktop sidebar again.
const fs = require("node:fs");
const path = require("node:path");
const acorn = require("acorn");
const { spawnSync } = require("node:child_process");
const { pathToFileURL } = require("node:url");
const { transformHeader } = require("../src/features/history/adapters/directory-filter-header");
const { PIN_STYLE } = require("../src/features/history/runtime/pin-style");
const { rebuildModule, rebuildReviewed } = require("../test/helpers/rebuild-module");
const root = path.resolve(__dirname, "..");
const browser = process.argv[2];
const windowSize = process.argv[3] ?? "800,650";
if (!browser) throw Error("Usage: node scripts/verify-ide-directory-filter-browser.cjs <chromium-executable>");
const directory = path.join(root, ".tmp", "ide-directory-filter-browser");
fs.mkdirSync(directory, { recursive: true });
const refreshed = process.argv[4] === "26.1123.92249";
const latest = refreshed || process.argv[4] === "26.1123";
const modern = latest || process.argv[4] === "26.1120";
const native = fs.readFileSync(path.join(root, refreshed ? "test/fixtures/codex-ide-header-26.1123.92249.txt" : latest ? "test/fixtures/codex-ide-header-26.1123.txt" : modern ? "test/fixtures/codex-ide-header-26.1120.txt" : "test/fixtures/codex-ide-header.txt"), "utf8");
const rebuilt = process.argv.includes("--rebuild-header") ? rebuildReviewed(native, refreshed ? "26.1123.92249" : latest ? "26.1123" : "26.1120", "header", { prefix: "rebuilt_",
  names: refreshed ? { We: "scope", q: "compiler", et: "explicitHost", J: "props", Le: "query", K: "current" } : {} }) : null;
const original = rebuilt?.source ?? native;
const rebuildMocks = source => rebuilt ? rebuildModule(source, { names: rebuilt.names, onlyKnown: true }).source : source;
const patched = transformHeader(original);
const ast = acorn.parse(patched, { ecmaVersion: "latest", sourceType: "module" });
const imports = ast.body.filter(n => n.type === "ImportDeclaration");
const locals = imports.flatMap(n => n.specifiers.map(s => s.local.name));
let executable = patched;
for (const node of ast.body.filter(n => ["ImportDeclaration", "ExportNamedDeclaration"].includes(n.type)).reverse()) executable = executable.slice(0, node.start) + executable.slice(node.end);
let itemFunction;
function walk(node) {
  if (!node || typeof node !== "object") return;
  if (node.type === "CallExpression" && node.arguments[0]?.type === "FunctionExpression" && node.callee.type === "SequenceExpression" && node.callee.expressions.at(-1)?.property?.name === "memo") itemFunction = patched.slice(node.arguments[0].start, node.arguments[0].end);
  for (const value of Object.values(node)) if (Array.isArray(value)) value.forEach(walk); else if (value?.type) walk(value);
}
walk(ast);
if (!itemFunction) throw Error("Native history item renderer not found");
const deps = path.join(root, ".tmp/directory-browser/node_modules");
const react = pathToFileURL(path.join(deps, "react/umd/react.development.js")).href;
const dom = pathToFileURL(path.join(deps, "react-dom/umd/react-dom.development.js")).href;
const html = path.join(directory, "check.html");
fs.writeFileSync(html, `<!doctype html><html lang="ja"><meta charset="utf-8"><style>
${PIN_STYLE}
body{font:14px system-ui;background:#202124;color:#eee;margin:12px}button,input{font:inherit;color:inherit;background:#303134;border:1px solid #777;border-radius:4px;padding:4px;margin:0}[data-native-row]{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:5px;width:100%;height:34px;min-width:0;overflow:hidden;box-sizing:border-box;border:0;background:transparent}#result{white-space:pre-wrap;font-size:12px}.flex{display:flex}.items-center{align-items:center}.justify-between{justify-content:space-between}.flex-col{flex-direction:column}.flex-1{flex:1}.no-drag{-webkit-app-region:no-drag}
</style><div id="root"></div><pre id="result">pending</pre><script src="${react}"></script><script src="${dom}"></script><script>
const failures=[];console.error=(...args)=>failures.push(args.join(' '));
const jsx={jsx:(type,props,key)=>React.createElement(type,key==null?props:{...props,key}),jsxs:(type,{children,...props},key)=>React.createElement(type,key==null?props:{...props,key},...children),Fragment:React.Fragment};
let projects={workspace:{rootPaths:['C:/src/one']}};
let conversations=[...Array.from({length:4},(_,i)=>({conversationId:'A'+(i+1),title:'Chat A'+(i+1),hostId:'local',cwd:'C:/src/one',createdAt:100-i,updatedAt:100-i})),
{conversationId:'B',title:'Chat B',hostId:'local',cwd:'C:/src/two',createdAt:90,updatedAt:90},
{conversationId:'sibling',title:'Sibling '+ '長い会話タイトル'.repeat(15),hostId:'local',cwd:'C:/src/one-more/'+ '長いフォルダー'.repeat(20),createdAt:80,updatedAt:80},
{conversationId:'remote',title:'Remote',hostId:'ssh:dev',cwd:'C:/src/one',createdAt:70,updatedAt:70},
{conversationId:'unknown',title:'Unknown',hostId:'local',createdAt:60,updatedAt:60}];
const noop=()=>undefined;
var ${locals.map(name => `${name}=noop`).join(",")};
${executable}
${refreshed ? rebuildMocks(require('./verify-ide-refreshed-mocks.cjs')) : latest ? rebuildMocks(require('./verify-ide-latest-mocks.cjs')) : modern ? rebuildMocks(require('./verify-ide-modern-mocks.cjs')) : `const cache={c:size=>React.useMemo(()=>Array(size).fill(Symbol.for('react.memo_cache_sentinel')),[])};
nn=vt=qt=Ht=St=Tt=kt=cache;$=q=Q=Z=J=Et=At=jsx;Y=X=Jt=React;
Lt=yt={default:(items,key)=>{const seen=new Set;return items.filter(item=>{const k=typeof key==='function'?key(item):item[key];if(seen.has(k))return false;seen.add(k);return true})}};
c=()=>React;y=()=>jsx;__cucDirectoryProjects={};__cucDirectoryPinsQuery={};__cucDirectoryStateQuery={};he={};Yt={};Ie={};j={};ut={};dt={};ae={};nt={};
const projectListeners=new Set,pendingStarts=[];
let pinsQuery={data:{threadIds:[]}}, savedQuery={data:null}, pinCalls=0, nativePinCalls=0, rejectPin=false, stateTail=Promise.resolve(), metadataMissing=false, hostResolutionMissing=false;
const nativeScope={get:noop};
__cucDirectoryPinHost=(get,id)=>hostResolutionMissing?null:conversations.find(row=>row.conversationId===id)?.hostId;
__cucDirectorySetPin=async()=>{nativePinCalls++;return true};
__cucDirectoryAwaitRpc=value=>Promise.resolve(value);
__cucDirectoryBridge={applicationState:{read:async key=>({value:JSON.parse(localStorage.getItem('harness.host.'+key)??'null')}),write:async(key,value)=>{pinCalls++;await new Promise(resolve=>setTimeout(resolve,20));if(rejectPin){rejectPin=false;return{success:false}}localStorage.setItem('harness.host.'+key,JSON.stringify(value));return{success:true}}}};
__cucDirectoryUpdateState=(scope,key,update)=>{const next=stateTail.catch(()=>{}).then(async()=>{const current=await __cucDirectoryBridge.applicationState.read(key),value=update(current.value);if(!(await __cucDirectoryBridge.applicationState.write(key,value)).success)throw Error('Host save failed');savedQuery={data:value};for(const listener of projectListeners)listener()});stateTail=next;return next};
g=atom=>React.useSyncExternalStore(listener=>{projectListeners.add(listener);return()=>projectListeners.delete(listener)},()=>atom===__cucDirectoryProjects?projects:atom===__cucDirectoryPinsQuery?pinsQuery:atom===he?pendingStarts:false);Ae='updated_at';
C=(atom,arg)=>atom===__cucDirectoryStateQuery?React.useSyncExternalStore(listener=>{projectListeners.add(listener);return()=>projectListeners.delete(listener)},()=>savedQuery):atom===Ie?new Map:atom===j?{summary:metadataMissing?undefined:conversations.find(row=>row.conversationId===(arg.threadId==='alias-A1'?'A1':arg.threadId)&&row.hostId===arg.hostId)}:
 atom===dt?arg.map(row=>({...row,title:conversations.find(c=>c.conversationId===row.threadId)?.title})):atom===ae?false:[];
let routePath='/new';d=()=>{const route=React.useSyncExternalStore(listener=>{projectListeners.add(listener);return()=>projectListeners.delete(listener)},()=>routePath),url=new URL(route,'https://example.invalid');return{pathname:url.pathname,search:url.search}};n=()=>{const match=/^\\/local\\/([^/]+)$/.exec(d().pathname);return match?{params:{conversationId:decodeURIComponent(match[1])}}:null};F=id=>id;qe=pathname=>pathname==='/new';Ze='/new';de=()=>({data:conversations});Je=()=>[];ye=()=>true;Oe=id=>'local:'+id;
$e=()=>({cancelPendingWorktree:noop});ve=()=>noop;w=()=>nativeScope;ke=fn=>fn;
E=(...parts)=>parts.filter(Boolean).join(' ');be=(title,query)=>(title??'').toLowerCase().includes(query);
const format=(message,values={})=>message.id?.startsWith('codex.recentTasksMenu.trigger')||/in progress/.test(message.defaultMessage??'')?'History':(message.defaultMessage??message.id).replace(/\\{total\\}/g,values.total??'');
p=()=>({formatMessage:format});f=props=>format(props,props.values);K=()=>jsx.jsx('span',{children:'now'});
ne=hprops=>jsx.jsx('button',{onClick:hprops.onClick,'aria-label':hprops['aria-label'],children:hprops.children});
h=props=>props.children;I=Ke=Te=He=We=()=>null;
ie=props=>jsx.jsxs(React.Fragment,{children:[jsx.jsx('div',{key:'trigger',children:props.triggerButton}),props.open?jsx.jsx('div',{key:'popup','data-history-popup':'',style:{position:'absolute',zIndex:100,top:'60px',left:'12px',width:'calc(100vw - 50px)',maxWidth:'740px',maxHeight:'480px',overflow:'auto',background:'#202124',border:'1px solid #666',borderRadius:'12px',padding:'10px',boxSizing:'border-box'},children:props.children}):null]});
W=props=>jsx.jsx('input',{id:props.id,type:'text',value:props.value??props.inputProps?.value??props.searchQuery,placeholder:props.placeholder,onChange:props.onChange??props.inputProps?.onChange});
U={Section:props=>jsx.jsx('section',{children:props.children})};re=props=>jsx.jsx('div',{children:props.children});
`}
__cucDirectoryNativeRow=props=>{const row=conversations.find(c=>c.conversationId===props.conversationId);return jsx.jsx('button',{'data-native-row':props.conversationId,onClick:props.onClick,children:jsx.jsxs(React.Fragment,{children:[jsx.jsxs('span',{key:'main',style:{display:'flex',alignItems:'center',gap:'6px',minWidth:0,overflow:'hidden'},children:[jsx.jsx('span',{key:'title',style:{overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'},children:row?.title}),jsx.jsx('span',{key:'suffix',style:{flexShrink:0,minWidth:0},children:props.titleSuffix})]}),jsx.jsx('span',{key:'meta',style:{flexShrink:0,opacity:0.6},children:props.metaContent})]})})};
${rebuilt?.names.Ut ?? "Ut"}=React.memo(${itemFunction});
const app=ReactDOM.createRoot(document.getElementById('root'));
const render=()=>ReactDOM.flushSync(()=>{for(const listener of projectListeners)listener();app.render(jsx.jsx(${rebuilt?.names.Zt ?? "Zt"},{}))});
const tick=()=>new Promise(resolve=>setTimeout(resolve,40));
const check=(value,message)=>{if(!value)throw Error(message)};
const popup=()=>document.querySelector('[data-history-popup]');
const keys=element=>Array.from(element.querySelectorAll('[data-native-row]')).map(e=>e.dataset.nativeRow).join(',');
const change=mode=>document.querySelector('button[data-cuc-scope="'+mode+'"]').click();
const pin=id=>popup().querySelector('[data-cuc-pin-id="'+id+'"]').click();
(async()=>{try{
if(location.hash.startsWith('#restart=')){
 const id=decodeURIComponent(location.hash.slice(9));
 savedQuery={data:(await __cucDirectoryBridge.applicationState.read('codex-ui-customizer.pins.v1')).value};render();change('all');await tick();
 window.dispatchEvent(new CustomEvent('open-recent-tasks-menu'));await tick();
 check(pinsQuery.data.threadIds.length===0&&popup().querySelector('[data-cuc-pin-id="'+id+'"]').getAttribute('aria-pressed')==='true','fresh runtime did not restore host-persisted pin');
 document.getElementById('result').textContent='PASS: fresh document/runtime restored host-persisted pin with an empty native pin cache';return;
}
localStorage.clear();conversations[0].hasUnreadTurn=true;render();await tick();
const cwdButton=document.querySelector('[data-cuc-directory-scope="ide-header"] button[data-cuc-scope="directory"]');
check(cwdButton.textContent==='cwd'&&cwdButton.dataset.selected==='true','cwd selected toggle missing');
check(getComputedStyle(cwdButton).backgroundColor!==getComputedStyle(document.querySelector('[data-cuc-scope="all"]')).backgroundColor,'selected toggle lacks contrast');
check(getComputedStyle(cwdButton).backgroundColor==='rgb(23, 62, 118)','selected scope background must be #173e76');
const listMore=document.querySelector('[data-cuc-pin-more]');
check(listMore&&getComputedStyle(listMore).borderTopWidth==='0px'&&listMore.querySelectorAll('circle').length===3,'list more action must be a borderless ellipsis icon');
check(listMore.getBoundingClientRect().right<=document.querySelector('[data-cuc-directory-scope]').getBoundingClientRect().left,'more action must precede all/cwd in list controls');
check(document.body.textContent.includes('Chats'),'native Chats header missing');
check(keys(document.getElementById('root'))==='A1,A2,A3','preview default scope');
let allButton=Array.from(document.querySelectorAll('button')).find(b=>b.textContent.includes('View all (4)'));
check(allButton,'filtered View all count');allButton.click();await tick();
check(popup()&&keys(popup())==='A1,A2,A3,A4','actual history popup filtered');
let hoverRow=popup().querySelector('[data-cuc-pin-row="A4"]'),hoverPin=hoverRow.querySelector('[data-cuc-pin-id]');
check(getComputedStyle(hoverPin).opacity==='0'&&hoverPin.querySelector('svg path').getAttribute('fill')==='none','unpinned control must be hidden with outline icon');
pin('A4');pin('A4');await tick();
check(pinCalls===1&&nativePinCalls===0&&popup()&&keys(popup())==='A4,A1,A2,A3','pinning must use persistent host storage when native pin service is absent');
check(keys(document.getElementById('root')).split(',').slice(0,3).join(',')==='A4,A1,A2','pinned chat must precede unread chat in preview');
check(getComputedStyle(popup().querySelector('[data-cuc-pin-id="A4"]')).opacity==='1'&&popup().querySelector('[data-cuc-pin-id="A4"] svg path').getAttribute('fill')==='currentColor','pinned control must stay visible and filled');
change('all');await tick();
check(document.querySelector('[data-cuc-scope="all"]').dataset.selected==='true'&&cwdButton.dataset.selected==='false','selected style must follow scope');
check(keys(popup())==='A4,A1,A2,A3,B,sibling,remote,unknown','All popup scope');
check(document.querySelector('[data-cuc-folder][title="C:/src/two"]'),'folder labels in actual row props');
check(document.body.textContent.includes('所属不明'),'unknown directory label');
const boxes=Array.from(popup().querySelectorAll('[data-native-row]')).map(row=>row.getBoundingClientRect());
check(boxes.every((box,i)=>box.height<=35&&(!i||box.top>=boxes[i-1].bottom)),'history rows overlap or gain a second line');
check(popup().scrollWidth<=popup().clientWidth+1,'history has horizontal overflow');
check(Array.from(popup().querySelectorAll('[data-cuc-folder]')).every(el=>el.getBoundingClientRect().width<=121),'long folder labels must truncate');
pin('B');await tick();change('directory');await tick();check(!keys(popup()).includes('B'),'pins must respect directory scope');
change('all');await tick();pin('B');await tick();change('directory');await tick();pin('A4');await tick();
rejectPin=true;pin('A3');await tick();check(document.querySelector('[role="alert"]')&&popup().querySelector('[data-cuc-pin-id="A3"]').getAttribute('aria-pressed')==='false','failed pin must remain unpinned and report error');
pin('A3');await tick();check(keys(popup()).startsWith('A3,'),'pin retry');pin('A3');await tick();change('all');await tick();
const input=document.querySelector('input');check(input,'native search input');
Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,'Chat B');input.dispatchEvent(new Event('input',{bubbles:true}));await tick();
check(keys(popup())==='B','native history search');
Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,'');input.dispatchEvent(new Event('input',{bubbles:true}));await tick();
change('directory');await tick();check(keys(popup())==='A1,A2,A3,A4','return from All');
projects={workspace:{rootPaths:['C:/empty']}};render();await tick();check(document.body.textContent.includes('このフォルダーの会話はありません'),'empty preview keeps selector');
projects={workspace:{rootPaths:['C:/src/one','C:/src/two']}};render();await tick();check(keys(popup())==='A1,A2,A3,A4,B','multi-root history');
change('all');await tick();pin('A4');await tick();check(localStorage.length>0&&__cucDirectoryPersistedPins.has(JSON.parse(localStorage.getItem('harness.host.codex-ui-customizer.pins.v1')),conversations.find(row=>row.conversationId==='A4')),'selection and verified host pin persistence');
routePath='/local/A1';render();await tick();
check(document.querySelectorAll('[data-cuc-directory-scope]').length===1&&popup().contains(document.querySelector('[data-cuc-directory-scope]')),'conversation mode must show scope only in open history');
let headerPin=document.querySelector('[data-cuc-header-pin="A1"] [data-cuc-pin-header="true"]');
check(Array.from(document.querySelectorAll('[data-cuc-pin-more]')).every(button=>popup().contains(button)),'conversation header must not add a more action');
check(headerPin&&getComputedStyle(headerPin).opacity==='1'&&headerPin.getAttribute('aria-pressed')==='false','active conversation must have a visible unpinned header toggle');
headerPin.click();await tick();
const listPin=popup().querySelector('[data-cuc-pin-id="A1"]');
check(headerPin.getAttribute('aria-pressed')==='true'&&getComputedStyle(headerPin).backgroundColor==='rgba(0, 0, 0, 0)'&&getComputedStyle(headerPin).color===getComputedStyle(listPin).color&&headerPin.querySelector('path').getAttribute('fill')===listPin.querySelector('path').getAttribute('fill')&&listPin.getAttribute('aria-pressed')==='true','header pin must share list appearance and saved state');
pin('A1');await tick();check(headerPin.getAttribute('aria-pressed')==='false'&&getComputedStyle(headerPin).opacity==='1','unpinning in history must update the visible header control');
metadataMissing=true;render();await tick();
headerPin=document.querySelector('[data-cuc-header-pin="A1"] [data-cuc-pin-header="true"]');
check(headerPin&&getComputedStyle(headerPin).opacity==='1'&&getComputedStyle(headerPin).pointerEvents!=='none'&&!headerPin.disabled,'header pin disappeared during metadata refetch');
headerPin.click();await tick();headerPin.click();await tick();
check(headerPin.getAttribute('aria-pressed')==='false'&&getComputedStyle(headerPin).opacity==='1'&&!headerPin.hasAttribute('data-cuc-pin-control'),'unpin must retain a clickable header action independently of row-hover CSS');
metadataMissing=false;routePath='/local/alias-A1';render();await tick();check(document.querySelector('[data-cuc-header-pin="A1"]'),'resolved canonical identity must support route aliases');
routePath='/local/remote?hostId=ssh%3Adev';render();await tick();
headerPin=document.querySelector('[data-cuc-header-pin="remote"] [data-cuc-pin-header="true"]');check(headerPin,'header pin did not follow route/host');headerPin.click();await tick();
check(__cucDirectoryPersistedPins.has((await __cucDirectoryBridge.applicationState.read('codex-ui-customizer.pins.v1')).value,{hostId:'ssh:dev',conversationId:'remote'}),'header pin saved the wrong execution host');
headerPin.click();await tick();
routePath='/local/remote';render();await tick();
headerPin=document.querySelector('[data-cuc-header-pin="remote"] [data-cuc-pin-header="true"]');headerPin.click();await tick();
metadataMissing=true;hostResolutionMissing=true;render();await tick();
headerPin=document.querySelector('[data-cuc-header-pin="remote"] [data-cuc-pin-header="true"]');check(headerPin,'header lost its confirmed host while refetching');headerPin.click();await tick();
check(!headerPin.disabled&&headerPin.getAttribute('aria-pressed')==='false'&&getComputedStyle(headerPin).opacity==='1','remote unpin must retain visible header control');
check(!__cucDirectoryPersistedPins.has((await __cucDirectoryBridge.applicationState.read('codex-ui-customizer.pins.v1')).value,{hostId:'ssh:dev',conversationId:'remote'}),'remote unpin used the wrong cached host');
metadataMissing=false;hostResolutionMissing=false;
routePath='/local/not-loaded';render();await tick();check(!document.querySelector('[data-cuc-header-pin]'),'unloaded conversation must not keep a stale header pin');
routePath='/settings';render();await tick();check(!document.querySelector('[data-cuc-header-pin]'),'non-chat routes must not show a header pin');
routePath='/local/A1';render();await tick();
popup().querySelector('[data-native-row="A1"]').click();await tick();
check(!popup()&&!document.querySelector('[data-cuc-directory-scope]'),'conversation mode must hide scope after closing history');
check(!document.querySelector('[data-cuc-pin-more]'),'conversation mode must not add a more action when history is closed');
window.dispatchEvent(new CustomEvent('open-recent-tasks-menu'));await tick();
check(popup().querySelector('[data-cuc-directory-scope]'),'conversation history must retain scope controls');
routePath='/new';render();await tick();
check(document.querySelectorAll('[data-cuc-directory-scope]').length===1&&!popup().contains(document.querySelector('[data-cuc-directory-scope]')),'home mode must show one header toggle');
check(document.querySelector('[data-cuc-scope="all"]').textContent==='all','lowercase all label');
// Simulate another extension host updating storage without updating this
// webview's query cache. Both surfaces must follow the refreshed saved state.
routePath='/local/A1';render();await tick();
const externalState=async ids=>{const value={schema:1,pins:ids.map(id=>({hostId:conversations.find(row=>row.conversationId===id).hostId,conversationId:id}))};await __cucDirectoryBridge.applicationState.write('codex-ui-customizer.pins.v1',value);window.dispatchEvent(new Event('focus'));await tick()};
await externalState(['A1']);
check(document.querySelector('[data-cuc-header-pin="A1"] button').getAttribute('aria-pressed')==='true','header missed external pin');
check(popup().querySelector('[data-cuc-pin-id="A1"]').getAttribute('aria-pressed')==='true','history missed external pin');
await externalState([]);
check(document.querySelector('[data-cuc-header-pin="A1"] button').getAttribute('aria-pressed')==='false','header missed external unpin');
check(popup().querySelector('[data-cuc-pin-id="A1"]').getAttribute('aria-pressed')==='false','history missed external unpin');
// Exercise bulk removal through the real React controls, including hidden pins,
// keyboard dismissal, cancellation, rejected writes, and fresh persisted reads.
const more=()=>document.querySelector('button[aria-label="会話一覧のその他の操作"]');
const action=label=>Array.from(document.querySelectorAll('[data-cuc-pin-menu] button')).find(button=>button.textContent===label);
more().click();await tick();check(action('ピン留めをすべて解除').disabled,'empty bulk action must be disabled');
check(getComputedStyle(action('ピン留めをすべて解除')).borderTopWidth==='0px'&&getComputedStyle(action('ピン留めをすべて解除')).textAlign==='left','menu item must be borderless and left aligned');
more().dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));await tick();
check(!document.querySelector('[data-cuc-pin-menu]')&&document.activeElement===more(),'Escape must dismiss menu and restore focus');
await externalState(['A1','B','remote']);change('directory');await tick();
more().click();await tick();action('ピン留めをすべて解除').click();await tick();
check(document.querySelector('[data-cuc-pin-menu]').textContent.includes('表示範囲に関係なく全件'),'confirmation must explain global scope');
check(document.activeElement===action('キャンセル'),'confirmation must focus Cancel');
action('キャンセル').click();await tick();
check((await __cucDirectoryBridge.applicationState.read('codex-ui-customizer.pins.v1')).value.pins.length===3,'cancel changed saved pins');
more().click();await tick();action('ピン留めをすべて解除').click();await tick();rejectPin=true;
action('ピン留めをすべて解除').click();await tick();
check(document.querySelector('[role="alert"]').textContent.includes('すべて解除できません'),'bulk save failure must be visible');
check((await __cucDirectoryBridge.applicationState.read('codex-ui-customizer.pins.v1')).value.pins.length===3,'rejected bulk write changed pins');
const bulkCalls=pinCalls;action('ピン留めをすべて解除').click();action('ピン留めをすべて解除')?.click();await tick();
check(pinCalls===bulkCalls+1,'duplicate bulk clicks must write once');
check((await __cucDirectoryBridge.applicationState.read('codex-ui-customizer.pins.v1')).value.pins.length===0,'bulk removal missed hidden or remote pins');
check(document.querySelector('[data-cuc-header-pin="A1"] button').getAttribute('aria-pressed')==='false','bulk removal did not update header');
check(!document.querySelector('[data-cuc-pin-menu]')&&!document.querySelector('[role="alert"]'),'successful retry must close menu and clear error');
check(conversations.length===8,'bulk removal deleted chats');
routePath='/new';render();await tick();
window.__cucTest={resetPins:externalState,route:pathname=>{routePath=pathname;render()}};
check(failures.length===0,'React errors: '+failures.join(' | '));
${process.argv.includes("--preview-pin-menu") ? `await externalState(['A1','B','remote']);more().click();await tick();action('ピン留めをすべて解除').click();await tick();
const menuBox=document.querySelector('[data-cuc-pin-menu]').getBoundingClientRect();check(menuBox.left>=0&&menuBox.right<=innerWidth,'bulk menu leaves viewport');` : ""}
${process.argv.includes("--preview-pin-list") ? `await externalState(['A1']);more().click();await tick();` : ""}
document.getElementById('result').textContent='PASS: bulk unpin confirmation/cancel/empty/error/retry/hidden hosts/persistence; header pin refetch; row CSS; route targets; saved pin sync; all/cwd; native history/search; layout; no React errors';
}catch(error){document.getElementById('result').textContent='FAIL: '+error.stack}})();
</script></html>`);
const run = spawnSync(browser, ["--headless", "--disable-gpu", "--no-first-run", "--no-default-browser-check", "--disable-breakpad", "--disable-crash-reporter", "--allow-file-access-from-files",
  "--virtual-time-budget=6000", `--window-size=${windowSize}`, `--screenshot=${path.join(directory, "preview.png")}`, `--user-data-dir=${path.join(directory, "profile")}`, "--dump-dom", pathToFileURL(html).href],
{ encoding: "utf8", timeout: 45000, maxBuffer: 4 * 1024 * 1024, env: { ...process.env, TEMP: directory, TMP: directory } });
fs.writeFileSync(path.join(directory, "result.html"), run.stdout ?? "");
fs.writeFileSync(path.join(directory, "browser.log"), run.stderr ?? "");
const outcome = run.stdout?.match(/<pre id="result">([\s\S]*?)<\/pre>/)?.[1];
process.stdout.write(`${outcome ?? run.error ?? "No browser result"}\nArtifacts: ${directory}\n`);
if (run.error || run.status !== 0 || !outcome?.startsWith("PASS:")) process.exitCode = 1;
