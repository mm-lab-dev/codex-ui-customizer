"use strict";

// Tests real React subscription/reconciliation in Chromium. Native Codex host
// services and its paginated list renderer are modeled, not launched.
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { pathToFileURL } = require("node:url");
const { createDirectoryFilterRuntime } = require("../src/features/history/directory-filter");

const root = path.resolve(__dirname, "..");
const browser = process.argv[2];
if (!browser) throw Error("Usage: node scripts/verify-directory-filter-browser.cjs <chromium-executable>");
const directory = path.join(root, ".tmp", "directory-filter-browser");
fs.mkdirSync(directory, { recursive: true });
const dependencies = path.join(root, ".tmp", "directory-browser", "node_modules");
const react = pathToFileURL(path.join(dependencies, "react", "umd", "react.development.js")).href;
const dom = pathToFileURL(path.join(dependencies, "react-dom", "umd", "react-dom.development.js")).href;
const htmlFile = path.join(directory, "check.html");
fs.writeFileSync(htmlFile, `<!doctype html><html lang="ja"><meta charset="utf-8"><style>
body{font:14px system-ui;background:#202124;color:#eee;width:360px;padding:20px}select{margin-bottom:12px}li{display:flex;justify-content:space-between;gap:12px;padding:8px}ul{padding:0}h2{font-size:14px}button{margin:8px}#result{white-space:pre-wrap;font:12px system-ui}
</style><div id="root"></div><pre id="result">pending</pre><script src="${react}"></script><script src="${dom}"></script><script>
const errors=[];console.error=(...args)=>errors.push(args.join(' '));
const jsx=(type,props)=>React.createElement(type,props);
let projects={workspace:{rootPaths:['C:/src/one']}};
let rows=[{key:'one',cwd:'C:/src/one',hostId:'local'}, {key:'two',cwd:'C:/src/two',hostId:'local'}, {key:'remote',cwd:'C:/src/one',hostId:'ssh:dev'}];
const factory=()=>(${createDirectoryFilterRuntime.toString()})(React,jsx,atom=>atom,()=>rows,()=>projects,localStorage,window,'ja');
let runtime=factory();
let appRoot=ReactDOM.createRoot(document.getElementById('root'));
function Original(props){return jsx('div',{children:[jsx('ul',{key:'rows',children:props.threadKeys.map(key=>jsx('li',{key,'data-key':key,children:[jsx('span',{key:'title',children:'会話 '+key}),jsx('span',{key:'detail',children:props.getRowSecondaryContent(key)})]}))}),jsx('button',{key:'more',id:'more',children:'さらに読み込む'})]})}
function App(){return jsx('main',{children:[jsx(runtime.Controls,{key:'scope'}),jsx('h2',{key:'pinned-title',children:'ピン留め'}),jsx('section',{key:'pinned',id:'pinned',children:jsx(runtime.List,{original:Original,listProps:{threadKeys:['two','one']}})}),jsx('h2',{key:'recent-title',children:'会話'}),jsx('section',{key:'recent',id:'recent',children:jsx(runtime.List,{original:Original,listProps:{threadKeys:['one','two','remote','unknown']}})})]})}
const render=()=>ReactDOM.flushSync(()=>appRoot.render(jsx(App,{})));
const tick=()=>new Promise(resolve=>setTimeout(resolve,30));
const keys=id=>Array.from(document.querySelectorAll('#'+id+' li')).map(el=>el.dataset.key).join(',');
const check=(ok,message)=>{if(!ok)throw Error(message)};
const change=value=>{const select=document.querySelector('select');select.value=value;select.dispatchEvent(new Event('change',{bubbles:true}))};
(async()=>{try{
 localStorage.clear();render();await tick();
 check(keys('recent')==='one'&&keys('pinned')==='one','default or pinned scope');
 change('all');await tick();
 check(keys('recent')==='one,two,remote,unknown'&&keys('pinned')==='two,one','subscription update');
 check(document.querySelector('[title="C:/src/two"]')&&document.body.textContent.includes('所属不明'),'All folder labels');
 check(document.querySelector('[title="ssh:dev: C:/src/one"]'),'remote host label');
 check(document.querySelector('button#more'),'pagination affordance');
 appRoot.unmount();runtime=factory();appRoot=ReactDOM.createRoot(document.getElementById('root'));render();await tick();
 check(document.querySelector('select').value==='all','persisted selection');
 change('directory');await tick();
 rows=[...rows,{key:'new',cwd:'C:/src/one/new',hostId:'local'}];render();await tick();
 check(keys('recent')==='one','native key set remains authoritative');
 projects={workspace:{rootPaths:['C:/src/two']}};render();await tick();
 check(keys('recent')==='two'&&keys('pinned')==='two','workspace change');
 projects={workspace:{rootPaths:['C:/src/one','C:/src/two']}};render();await tick();
 check(keys('recent')==='one,two','multi-root');
 projects={};render();await tick();
 check(document.querySelector('select').disabled&&keys('recent')==='one,two,remote,unknown','no-folder fallback');
 projects={workspace:{rootPaths:['C:/src/one']}};render();change('all');await tick();
 check(errors.length===0,'React errors: '+errors.join(' | '));
 document.getElementById('result').textContent='PASS: default scope, live switching across pinned/recent lists, folder labels, remote isolation, pagination control, persisted selection, metadata updates, folder changes, multi-root, empty workspace; no React errors';
}catch(error){document.getElementById('result').textContent='FAIL: '+error.stack}})();
</script></html>`);
const run = spawnSync(browser, ["--headless", "--disable-gpu", "--no-first-run", "--no-default-browser-check", "--disable-breakpad", "--disable-crash-reporter",
  "--allow-file-access-from-files", "--virtual-time-budget=4000", `--user-data-dir=${path.join(directory, "profile")}`, "--dump-dom", pathToFileURL(htmlFile).href],
{ encoding: "utf8", timeout: 45000, maxBuffer: 4 * 1024 * 1024, env: { ...process.env, TEMP: directory, TMP: directory } });
fs.writeFileSync(path.join(directory, "result.html"), run.stdout ?? "");
fs.writeFileSync(path.join(directory, "browser.log"), run.stderr ?? "");
const outcome = run.stdout?.match(/<pre id="result">([\s\S]*?)<\/pre>/)?.[1];
process.stdout.write(`${outcome ?? run.error ?? "No browser result"}\nArtifacts: ${directory}\n`);
if (run.error || run.status !== 0 || !outcome?.startsWith("PASS:")) process.exitCode = 1;
