"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { spawnSync } = require("node:child_process");
const acorn = require("acorn");
const { transformHeader } = require("../src/features/history/adapters/directory-filter-header");
const { createStartupChat } = require("../src/features/history/runtime/startup-chat");
const { rebuildReviewed } = require("../test/helpers/rebuild-module");
const root = path.resolve(__dirname, "..");
const browser = process.argv[2];
if (!browser) throw Error("Usage: node scripts/verify-startup-chat-browser.cjs <chromium-executable> [layout | --patched-26.1117 <header>]");
const historical = process.argv[3] === "--patched-26.1117";
const refreshed = process.argv[3] === "26.1123.92249";
const latest = refreshed || process.argv[3] === "26.1123";
const directory = path.join(root, historical ? ".tmp/startup-chat-browser-26.1117" : refreshed ? ".tmp/startup-chat-browser-26.1123.92249" : latest ? ".tmp/startup-chat-browser-26.1123" : ".tmp/startup-chat-browser");
fs.mkdirSync(directory, { recursive: true });
const native = fs.readFileSync(path.join(root, refreshed ? "test/fixtures/codex-ide-header-26.1123.92249.txt" : latest ? "test/fixtures/codex-ide-header-26.1123.txt" : "test/fixtures/codex-ide-header-26.1120.txt"), "utf8");
const rebuilt = process.argv.includes("--rebuild-header") ? rebuildReviewed(native, refreshed ? "26.1123.92249" : latest ? "26.1123" : "26.1120", "header", { prefix: "rebuilt_", names: refreshed ? { We: "scope", q: "compiler", et: "location", J: "props", Le: "query", K: "current" } : {} }) : null;
const source = rebuilt?.source ?? native;
const wrappers = (historical ? [false] : [false, true]).map(directoryFilter => {
  const patched = historical ? fs.readFileSync(process.argv[4], "utf8") : transformHeader(source, { directoryFilter, startupChat: true });
  const ast = acorn.parse(patched, { ecmaVersion: "latest", sourceType: "module" });
  const node = ast.body.find(node => node.id?.name === (rebuilt?.names.Zt ?? "Zt"));
  const aliases = ast.body.find(node => node.type === "VariableDeclaration" && node.declarations.some(item => item.id.name === "__cucStartupNative"));
  const component = patched.slice(node.start, node.end);
  return aliases ? `(()=>{${patched.slice(aliases.start, aliases.end)};return ${component}})()` : component;
});
const dependencies = path.join(root, ".tmp/directory-browser/node_modules");
const html = path.join(directory, "check.html");
fs.writeFileSync(html, `<!doctype html><html><meta charset="utf-8"><body>
<div id="root"></div><div data-composer-input><div class="ProseMirror" contenteditable="true"></div></div><pre id="result">pending</pre>
<script src="${pathToFileURL(path.join(dependencies, "react/umd/react.development.js")).href}"></script>
<script src="${pathToFileURL(path.join(dependencies, "react-dom/umd/react-dom.development.js")).href}"></script>
<script>
const factory=(${createStartupChat.toString()}),wrappers=${JSON.stringify(wrappers)};
const errors=[];console.error=(...args)=>errors.push(args.join(' '));
const check=(value,message)=>{if(!value)throw Error(message)};
const tick=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const row=(id,cwd,recencyAt)=>({kind:'local',conversation:{conversationId:id,hostId:'local',cwd,recencyAt}});
async function run(wrapper,scenario){
 let route={pathname:'/',search:''};const projects={one:{rootPaths:['/repo']}},calls=[];
 let query={data:[],isSuccess:false,isFetching:true};
 const feature=factory(document,window),app=ReactDOM.createRoot(document.getElementById('root'));
 const hooks={p:()=>route,__cucStartupNavigate:()=>navigate,k:()=>projects,__cucStartupProjects:{},te:()=>query,
  Mt:rows=>React.useMemo(()=>rows,[rows]),__cucDirectoryOriginalPt:rows=>React.useMemo(()=>rows,[rows]),
  r:()=>React,d:()=>({jsx:React.createElement}),__cucStartupChat:feature,__cucStartupOriginalHeader:()=>React.createElement('span',null,'Codex header')};
 ${historical ? "Object.assign(hooks,{i:hooks.k,O:hooks.r,r:hooks.d});" : refreshed ? "Object.assign(hooks,{et:hooks.p,Le:hooks.k,ce:hooks.te,We:hooks.r,q:()=>({c:()=>[]}),J:hooks.d});" : latest ? "Object.assign(hooks,{$e:hooks.p,ze:hooks.k,ue:hooks.te,Xe:hooks.r,W:hooks.d});" : ""}
 ${rebuilt ? `const rebuiltNames=${JSON.stringify(rebuilt.names)};Object.assign(hooks,Object.fromEntries(Object.entries(hooks).filter(([name])=>rebuiltNames[name]).map(([name,value])=>[rebuiltNames[name],value])));` : ""}
 function navigate(path,options){calls.push({path,options});route={pathname:path,search:''};render()}
 const Component=Function(...Object.keys(hooks),'return ('+wrapper+')')(...Object.values(hooks));
 function render(){ReactDOM.flushSync(()=>app.render(React.createElement(React.StrictMode,null,React.createElement(Component))))}
 try{
  render();await tick(30);check(calls.length===0,'opened before native query completed');
  query={data:[row('pinned-old','/repo',1),row('outside','/other',500),row('newest','/repo/subfolder',20)],isSuccess:true,isFetching:false};
  render();
  if(scenario==='restored'){route={pathname:'/local/restored',search:''};render()}
  if(scenario==='draft')document.querySelector('.ProseMirror').textContent='unsent draft';
  if(scenario==='empty'){query={...query,data:[row('outside','/other',500)]};render()}
  await tick(350);
  if(scenario==='normal'){
   check(calls.length===1&&calls[0].path==='/local/newest','did not choose newest cwd chat');
   check(calls[0].options.replace===true,'startup should replace home route');
  }else check(calls.length===0,scenario+' was overwritten');
  query={...query,data:[row('later','/repo',900)]};render();await tick(280);
  check(calls.length===(scenario==='normal'?1:0),'startup repeated after history update');
 }finally{feature.stop();app.unmount();document.querySelector('.ProseMirror').textContent=''}
}
(async()=>{try{
 for(const wrapper of wrappers)for(const scenario of ['normal','restored','draft','empty'])await run(wrapper,scenario);
 check(errors.length===0,'React errors: '+errors.join(' | '));
 document.getElementById('result').textContent='PASS: ${historical ? "startup-only" : "both directory-filter modes"}; native-query readiness; cwd activity; StrictMode once-only navigation; restored route, drafts and empty cwd preserved; no React errors';
}catch(error){document.getElementById('result').textContent='FAIL: '+error.stack}})();
</script></body></html>`);
const run = spawnSync(browser, ["--headless", "--disable-gpu", "--no-first-run", "--no-default-browser-check", "--disable-breakpad", "--disable-crash-reporter", "--allow-file-access-from-files",
  "--virtual-time-budget=10000", `--user-data-dir=${path.join(directory, "profile")}`, "--dump-dom", pathToFileURL(html).href],
{ encoding: "utf8", timeout: 45000, maxBuffer: 4 * 1024 * 1024, env: { ...process.env, TEMP: directory, TMP: directory } });
fs.writeFileSync(path.join(directory, "result.html"), run.stdout ?? "");
fs.writeFileSync(path.join(directory, "browser.log"), run.stderr ?? "");
const outcome = run.stdout?.match(/<pre id="result">([\s\S]*?)<\/pre>/)?.[1];
process.stdout.write(`${outcome ?? run.error ?? "No browser result"}\nArtifacts: ${directory}\n`);
if (run.error || run.status !== 0 || !outcome?.startsWith("PASS:")) process.exitCode = 1;
