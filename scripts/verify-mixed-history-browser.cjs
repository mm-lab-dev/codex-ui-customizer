"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { spawnSync } = require("node:child_process");
const acorn = require("acorn");

const [browser, version, patchedFile, outputDirectory] = process.argv.slice(2);
const variants = {
  "26.1007.21434": ["vn", "Fn", "id", `
    const Cn=compiler, Re={}, Pt={}, Ft={}, f=()=>scope, i=intl, st=noOp, se=auth, l=read, y=noRoute,
      ce=emptyQuery, mt=noOp, un=allow, fn=useItems, wn=React, yn=remote, _t=matches, be=row=>row.title,
      bn=empty, W=section, Lt=Search, Qt=NativeTabs, qt=empty, Le=CloudRow, Vt=empty, on=empty, xn=empty,
      Sn=empty, Tn=LocalRow, o=empty, ee=empty, ne=empty, En=MixedRow, v=()=>React, n=()=>Z, p=getLocation, z=getQuery;`],
  "26.1021.22027": ["Cn", "Vn", "conversationId", `
    const kn=compiler, T={}, zt={}, Bt={}, b=()=>scope, ee=intl, Ke=noOp, de=auth, te=read, E=noRoute,
      Re=emptyQuery, Je=noOp, hn=allow, _n=useItems, An=React, Tn=remote, ke=matches, wn=keyFor,
      Ot={}, x=titles, En=empty, xe=section, Ht=Search, rn=NativeTabs, Qt=empty, ft=CloudRow, Kt=empty,
      dn=empty, Dn=empty, On=empty, jn=LocalRow, v=empty, F=empty, re=empty, Mn=MixedRow,
      u=()=>React, d=()=>Z, ne=getLocation, vt=getQuery;`],
  "26.1106.51428": ["Fn", "$n", "conversationId", `
    const Vn=compiler, Qe={}, Zt={}, Qt={}, c=()=>scope, te=intl, Fe=noOp, I=auth, s=read, u=noRoute,
      ut=emptyQuery, ye=noOp, Dn=allow, kn=useItems, Hn=React, Ln=remote, G=matches, In=keyFor,
      Bt={}, a=titles, Rn=empty, Tt=section, en=Search, gn=NativeTabs, dn=empty, Se=CloudRow, an=empty,
      Cn=empty, zn=empty, Bn=empty, Un=LocalRow, O=empty, q=empty, Ot=empty, Wn=MixedRow,
      k=()=>React, l=()=>Z, _=getLocation, z=getQuery;`],
};
if (!outputDirectory || !variants[version]) throw Error("Usage: node scripts/verify-mixed-history-browser.cjs <chromium | --prepare-only> <Codex version> <patched header> <workspace output directory>");
const root = path.resolve(__dirname, ".."), directory = path.resolve(outputDirectory);
if (!directory.startsWith(root + path.sep)) throw Error("Browser output must stay within the repository.");
fs.mkdirSync(directory, { recursive: true });
const [popup, header, idField, mocks] = variants[version];
const patched = fs.readFileSync(patchedFile, "utf8");
const ast = acorn.parse(patched, { ecmaVersion: "latest", sourceType: "module" });
const names = new Set([popup, header, "__cucHistoryGet", "__cucHistoryNativePopup", "__cucStartupNative", "__cucStartupChat"]);
const generated = ast.body.filter(node => names.has(node.id?.name) || node.declarations?.some(item => names.has(item.id.name)));
if (generated.length !== names.size) throw Error("Could not locate the generated startup and popup code.");

for (const name of ["react", "react-dom"]) {
  const dependency = path.join(root, ".tmp/directory-browser/node_modules", name, `umd/${name}.development.js`);
  fs.copyFileSync(dependency, path.join(directory, `${name}.js`));
}

const html = path.join(directory, "check.html");
fs.writeFileSync(html, `<!doctype html><html lang="en"><meta charset="utf-8">
<div id="root"></div><pre id="result">pending</pre>
<script src="./react.js"></script><script src="./react-dom.js"></script><script>
const vscode = typeof acquireVsCodeApi === 'function' ? acquireVsCodeApi() : null;
const report = message => { document.getElementById('result').textContent = message; vscode?.postMessage({message}); };
const errors = []; console.error = (...args) => errors.push(args.join(' '));
const jsx = (type, props, key) => React.createElement(type, {...props,key});
const jsxs = (type, {children,...props}, key) => React.createElement(type, {...props,key}, ...children);
const Z = {jsx,jsxs,Fragment:React.Fragment};
const compiler = {c:size=>React.useMemo(()=>Array(size).fill(Symbol.for('react.memo_cache_sentinel')),[])};
const check = (condition, error) => { if(!condition) throw Error(error); };
const empty = () => null, noOp = () => undefined, allow = () => true, auth = () => ({authMethod:'chatgpt'});
const intl = () => ({}), noRoute = () => null, emptyQuery = () => ({data:[]}), section = {Section:'section'};
const remote = row => row.kind === 'remote';
const matches = (title, query) => title?.toLowerCase().includes(query);
const id = item => item[${JSON.stringify(idField)}];
const conversation = (conversationId,cwd,title,recencyAt) => ({[${JSON.stringify(idField)}]:conversationId,cwd,title,recencyAt,hostId:'local'});
const rows = [conversation('same','C:/repo','Same title',10),conversation('child','C:/repo/sub','Nested project',25),
  conversation('outside','C:/repo-other','Outside folder',150),conversation('unknown',null,'Unknown folder',300)];
const tasks = [{id:'same',title:'Same title'}];
const keyFor = row => ({hostId:row.hostId,threadId:id(row)});
const titles = (_, keys) => keys.map(key=>({...key,title:rows.find(row=>id(row)===key.threadId)?.title}));
const useItems = (cloud,local,environment) => React.useMemo(()=>{
  check(environment===null,'wrong native list arguments');
  return [...(cloud??[]).map(task=>({kind:'remote',key:'task:'+task.id,task})),
   ...local.map(conversation=>({kind:'local',key:'local:'+id(conversation),conversation}))];
},[cloud,local,environment]);
const __cucHistoryProjects = {}, __cucStartupProjects = {}, projects = {repo:{rootPaths:['c:/REPO']}};
let tab = 'recent', active = false, clicks = 0, closed = 0, route = {pathname:'/',search:''};
let query = {data:rows,isSuccess:false,isFetching:true};
const getLocation = () => route, getQuery = () => query;
const read = atom => atom===__cucHistoryProjects||atom===__cucStartupProjects ? projects : tab;
const scope = {set:(_,value)=>{tab=value;render();}};
const NativeTabs = ({onSelect}) => jsxs('div',{children:['recent','local','cloud'].map(tab=>jsx('button',{'data-native-tab':tab,onClick:()=>onSelect(tab),children:tab},tab))});
const Search = ({searchQuery,onQueryChange}) => jsxs('div',{children:[jsx('label',{htmlFor:'recent-tasks-search',children:'Search recent chats'}),
  jsx('input',{id:'recent-tasks-search',value:searchQuery,onChange:()=>{},onInput:event=>onQueryChange(event.target.value)})]});
const nativeRow = (title,onClose) => jsx('button',{'data-native-row':'',onClick:()=>{clicks++;onClose();},children:title});
const LocalRow = ({conversationId,onClose}) => nativeRow(rows.find(row=>id(row)===conversationId)?.title,onClose);
const CloudRow = ({task,onClose}) => nativeRow(task.title,onClose);
const MixedRow = ({item,onClose}) => nativeRow(item.task?.title??item.conversation?.title,onClose);
const navigated = [], navigate = (pathname,options) => {navigated.push({pathname,options});route={pathname,search:''};render();};
const __cucStartupNavigate = () => navigate, __cucStartupOriginalHeader = () => null;
var __cucHistoryBridge;
${mocks}
${generated.map(node=>patched.slice(node.start,node.end)).join("\n")}
const app = ReactDOM.createRoot(document.getElementById('root'));
const cloudtasksQuery = {data:tasks};
const render = () => ReactDOM.flushSync(()=>app.render(jsx(React.StrictMode,{children:jsxs(React.Fragment,{children:[
  jsx(${header},{},'header'), active ? jsx(${popup},{localConversations:rows,cloudtasksQuery,onClose:()=>closed++},'popup') : null,
]})})));
const settle = (ms=40) => new Promise(resolve=>setTimeout(resolve,ms));
const row = (host,id) => [...document.querySelectorAll('[data-cuc-history-row]')].find(el=>el.dataset.cucHistoryKey===JSON.stringify([host,id]));
const scopeButton = key => document.querySelector('[data-cuc-history-scope="'+key+'"]');
const nativeTab = key => document.querySelector('[data-native-tab="'+key+'"]').click();
const pin = (host,id) => row(host,id).querySelector('[data-cuc-history-pin]');
const pressed = el => el.getAttribute('aria-pressed')==='true';
async function run(){
 localStorage.removeItem('codex-ui-customizer.history-popup.v1.pins');
 localStorage.removeItem('codex-ui-customizer.history-popup.v1.scope');
 render(); await settle(300); check(!navigated.length,'startup ignored query readiness');
 query={...query,isSuccess:true,isFetching:false}; render(); await settle(350);
 check(navigated.length===1 && navigated[0].pathname==='/local/child' && navigated[0].options.replace===true,'startup selected the wrong chat');
 active=true; render(); await settle();
 check(pressed(scopeButton('directory')),'folder scope missing');
 check(row(null,'same').hidden && row('local','outside').hidden && !row('local','same').hidden && !row('local','unknown').hidden,'mixed folder membership');
 scopeButton('all').click(); pin('local','same').click(); pin(null,'same').click();
 check(pressed(pin(null,'same')) && pressed(pin('local','same')) && clicks===0,'cloud/local pin collision or native activation');
 nativeTab('local'); await settle();
 check(!row(null,'same') && pressed(pin('local','same')),'local-only rendering or pin identity');
 nativeTab('cloud'); await settle();
 check(!row('local','same') && pressed(pin(null,'same')),'cloud-only rendering or pin identity');
 scopeButton('directory').click(); check(row(null,'same').hidden,'folder scope should exclude cloud tasks');
 nativeTab('recent'); await settle();
 const search=document.getElementById('recent-tasks-search');
 Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(search,'Nested');
 search.dispatchEvent(new Event('input',{bubbles:true})); await settle();
 check(document.querySelectorAll('[data-cuc-history-row]').length===1 && !!row('local','child'),'native search was disrupted');
 row('local','child').querySelector('[data-native-row]').click();
 check(clicks===1 && closed===1 && navigated.length===1,'native navigation or once-only startup');
 check(errors.length===0,'React errors: '+errors.join(' | '));
}
run().then(()=>report('PASS: mixed, local and cloud rows, scoped pins, search, native navigation and startup')).catch(error=>report('FAIL: '+error.stack));
</script></html>`);

if (browser !== "--prepare-only") {
  const run = spawnSync(browser, ["--headless", "--disable-gpu", "--no-first-run", "--no-default-browser-check", "--disable-breakpad", "--disable-crash-reporter",
    "--allow-file-access-from-files", "--virtual-time-budget=10000", `--user-data-dir=${path.join(directory, "profile")}`, "--dump-dom", pathToFileURL(html).href],
  { encoding: "utf8", timeout: 45000, maxBuffer: 4 * 1024 * 1024, env: { ...process.env, TEMP: directory, TMP: directory } });
  const result = run.stdout?.match(/<pre id="result">([\s\S]*?)<\/pre>/)?.[1];
  fs.writeFileSync(path.join(directory, "result.html"), run.stdout ?? "");
  fs.writeFileSync(path.join(directory, "browser.log"), run.stderr ?? "");
  console.log(result ?? run.error ?? "No browser result");
  if (run.error || run.status !== 0 || !result?.startsWith("PASS:")) process.exitCode = 1;
}
