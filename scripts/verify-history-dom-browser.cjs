"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { spawnSync } = require("node:child_process");
const acorn = require("acorn");

const [browser, patchedFile, outputDirectory] = process.argv.slice(2);
if (!outputDirectory) throw Error("Usage: node scripts/verify-history-dom-browser.cjs <chromium-executable | --prepare-only> <patched-header> <workspace-output-directory>");
const root = path.resolve(__dirname, ".."), directory = path.resolve(outputDirectory);
if (!directory.startsWith(root + path.sep)) throw Error("Browser output must stay within the repository.");
fs.mkdirSync(directory, { recursive: true });
const patched = fs.readFileSync(patchedFile, "utf8");
const ast = acorn.parse(patched, { ecmaVersion: "latest", sourceType: "module" });
const native = ast.body.filter(node => ["Rt", "__cucHistoryNativePopup", "__cucHistoryGet", "zt"].includes(node.id?.name));
if (native.length !== 4) throw Error("Expected the generated history popup and original Codex history renderer.");

const dependencies = path.join(root, ".tmp/directory-browser/node_modules");
for (const name of ["react", "react-dom"]) fs.copyFileSync(path.join(dependencies, name, `umd/${name}.development.js`), path.join(directory, `${name}.js`));

// Render the generated popup bridge and real Codex popup body. The surrounding
// routes, conversation service, and the low-level row are local test doubles.
const html = path.join(directory, "check.html");
fs.writeFileSync(html, `<!doctype html><html lang="en"><meta charset="utf-8">
<div id="root"></div><pre id="result">pending</pre>
<script src="./react.js"></script><script src="./react-dom.js"></script><script>
const vscode = typeof acquireVsCodeApi === 'function' ? acquireVsCodeApi() : null;
const report = message => { document.getElementById('result').textContent = message; vscode?.postMessage({message}); };
const errors = []; console.error = (...args) => errors.push(args.join(' '));
const jsx = (type, props, key) => React.createElement(type, {...props, key});
const jsxs = (type, {children, ...props}, key) => React.createElement(type, {...props, key}, ...children);
const Z = {jsx,jsxs,Fragment:React.Fragment}, r = () => Z, Ht = React, O = () => React;
const Vt = {c:size => React.useMemo(() => Array(size).fill(Symbol.for('react.memo_cache_sentinel')), [])};
const m = () => null, d = () => null, Ke = () => null, z = {Section:'section'}, Et = () => 'No search matches', St = () => 'No chats';
const Ee = (text, query) => text?.toLowerCase().includes(query), Bt = () => '';
const yt = ({searchQuery,onQueryChange}) => jsx('input',{id:'recent-tasks-search',value:searchQuery,readOnly:false,onChange:()=>{},onInput:e=>onQueryChange(e.target.value)});
const __cucHistoryProjects = {};
const i = atom => { if(atom !== __cucHistoryProjects) throw Error('Wrong workspace atom'); return projects; };
let projects={work:{rootPaths:['/repo']}}, closed = 0, advanced = 0;
const row = (conversationId, hostId, cwd, title) => ({conversationId,hostId,cwd,title});
const same = row('same-id','local','/repo','Same title');
const remote = row('same-id','remote-a','/repo','Same title');
const other = row('other','local','/repo-similar','Same title');
const unknown = row('unknown','local',null,'Unknown folder');
const child = row('child','local','/repo/child','Nested project');
let rows=[same,remote,other,unknown,child];
const Mt = entries => React.useMemo(() => entries.map((entry,index)=>({kind:'local',key:index+':'+entry.conversationId,conversation:entry})), [entries]);
const lt = {}, c = (_, keys) => keys.map(key => ({...key,title:rows.find(row=>row.conversationId===key.threadId&&row.hostId===key.hostId)?.title}));
const Ut = ({item,onClose}) => jsx('button',{type:'button','data-native-row':'',onClick:()=>{advanced++;onClose();},children:item.conversation.title});
var __cucHistoryBridge;
${native.map(node => patched.slice(node.start,node.end)).join("\n")}
let extra = false, ambiguous = false, open = true, epoch = 0;
const app = ReactDOM.createRoot(document.getElementById('root'));
const render = () => ReactDOM.flushSync(() => app.render(jsx(React.StrictMode,{children: jsxs(React.Fragment,{children:[
  extra ? jsx('input',{id:'recent-tasks-search',hidden:!ambiguous},'other-search') : null,
  open ? jsx(Rt,{localConversations:rows,onClose:()=>closed++,autoFocusSearch:false},epoch) : null,
]})})));
const settle = () => new Promise(resolve=>setTimeout(resolve,40));
const check = (condition,message) => { if(!condition) throw Error(message); };
const select = scope => document.querySelector('[data-cuc-history-scope="'+scope+'"]').click();
const getRow = (host,id) => Array.from(document.querySelectorAll('[data-cuc-history-row]')).find(e=>e.dataset.cucHistoryKey === JSON.stringify([host,id]));
const pin = (host,id) => getRow(host,id)?.querySelector('[data-cuc-history-pin]');
const pressed = button => button?.getAttribute('aria-pressed');
const storageKey = 'codex-ui-customizer.history-popup.v1.pins';
const run = async()=>{
 const remembered = new URLSearchParams(location.search).has('remembered');
 if (!remembered) { localStorage.removeItem(storageKey); localStorage.removeItem('codex-ui-customizer.history-popup.v1.scope'); }
 render(); await settle();
 check(pressed(document.querySelector('[data-cuc-history-scope="directory"]')) === (remembered?'false':'true'),'scope preference');
 if (remembered) { check(pressed(pin('remote-a','same-id'))==='true'&&pressed(pin('local','same-id'))==='false','pin state did not survive document reload'); return; }
 check(!getRow('local','same-id').hidden && !getRow('local','child').hidden && !getRow('local','unknown').hidden,'current, nested, or unknown row unexpectedly hidden');
 check(getRow('local','other').hidden && getRow('remote-a','same-id').hidden,'sibling path or another host leaked into the folder');
 select('all'); await settle();
 const local = pin('local','same-id'), distant = pin('remote-a','same-id');
 local.click(); distant.click(); local.click();
 check(pressed(local)==='false'&&pressed(distant)==='true','same title or ID on separate hosts collided');
 check(!advanced && !closed,'pin activated the native conversation row');
 const input=document.getElementById('recent-tasks-search');
 Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,'Nested');
 input.dispatchEvent(new Event('input',{bubbles:true})); await settle();
 check(document.querySelectorAll('[data-cuc-history-row]').length===1 && !!getRow('local','child'),'native search did not narrow the popup');
 Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,'');
 input.dispatchEvent(new Event('input',{bubbles:true})); await settle();
 check(pressed(pin('remote-a','same-id'))==='true','pin lost after native search rerender');
 select('directory'); projects={different:{rootPaths:['/repo-similar']}}; render(); await settle();
 check(getRow('local','same-id').hidden && !getRow('local','other').hidden && !getRow('local','unknown').hidden,'workspace change did not update membership');
 check(!document.getElementById('root').innerHTML.includes('/repo'),'working path leaked into DOM');
 const originalRows = rows;
 rows = [...rows, row('windows','local','c:/cuC-work/subfolder','Windows path'),row('windows-sibling','local','C:/CUC-work-sibling','Windows sibling')];
 projects={windows:{rootPaths:['C:\\\\CUC-work\\\\']}}; render(); await settle();
 check(!getRow('local','windows').hidden && getRow('local','windows-sibling').hidden,'Windows path case, separators, or sibling boundary');
 rows = originalRows;
 projects={}; render(); await settle();
 check(document.querySelector('[data-cuc-history-scope="directory"]').disabled && !getRow('remote-a','same-id').hidden,'empty workspace must show all rows');
 projects={work:{rootPaths:['/repo']}}; extra=true; render(); await settle();
 check(!!pin('local','same-id'),'hidden competing search blocked the real popup');
 ambiguous=true; render(); await settle();
 check(!document.querySelector('[data-cuc-history-pin]')&&!getRow('local','other').hidden,'ambiguous visible search must clear all annotations');
 extra=false; ambiguous=false; rows=[...rows,{...same}]; render(); await settle();
 check(!pin('local','same-id') && !!pin('remote-a','same-id'),'duplicate stable keys got an unsafe pin button');
 rows=rows.slice(0,-1); select('all'); open=false; render(); await settle();
 document.documentElement.lang='ja'; epoch++; open=true; render(); await settle();
 check(pin('local','same-id').getAttribute('aria-label')==='会話をピン留め','reopened popup did not use localized controls');
 check(pressed(pin('remote-a','same-id'))==='true','pin state lost after reopening');
 getRow('local','same-id').querySelector('[data-native-row]').click();
 check(advanced===1 && closed===1,'native row navigation was disrupted');
 check(errors.length===0,'React errors: '+errors.join(' | '));
};
run().then(()=>report('PASS: folder scope, duplicate titles/IDs, persistence, native search and navigation, popup ambiguity and localization')).catch(error=>report('FAIL: '+error.stack));
</script></html>`);

if (browser !== "--prepare-only") for (const query of ["", "?remembered=1"]) {
  const run = spawnSync(browser, ["--headless", "--disable-gpu", "--no-first-run", "--no-default-browser-check", "--disable-breakpad", "--disable-crash-reporter", "--allow-file-access-from-files",
    "--virtual-time-budget=8000", `--user-data-dir=${path.join(directory, "profile")}`, "--dump-dom", pathToFileURL(html).href + query],
  { encoding: "utf8", timeout: 45000, env: { ...process.env, TEMP: directory, TMP: directory } });
  const outcome = run.stdout?.match(/<pre id="result">([\s\S]*?)<\/pre>/)?.[1];
  fs.writeFileSync(path.join(directory, query ? "reload.html" : "result.html"), run.stdout ?? "");
  console.log(outcome ?? run.stderr ?? run.error);
  if (run.error || run.status !== 0 || !outcome?.startsWith("PASS:")) process.exit(1);
}
