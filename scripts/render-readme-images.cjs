"use strict";

// Reproducible, explicitly illustrative README previews. Sample conversation
// metadata only; real toggle/pin components and styling, with modeled services.
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { pathToFileURL } = require("node:url");
const { createHeaderDirectoryFilter } = require("../src/features/history/adapters/directory-filter-header");
const { createConversationPins } = require("../src/features/history/runtime/conversation-pins");
const { PIN_STYLE } = require("../src/features/history/runtime/pin-style");
const { DEFAULTS } = require("../src/features/message-style/style");
const root = path.resolve(__dirname, "..");
const browser = process.argv[2];
if (!browser) throw Error("Usage: node scripts/render-readme-images.cjs <chromium-executable>");
const work = path.join(root, ".tmp", "readme-images");
const destination = path.join(root, "resources", "readme");
fs.mkdirSync(work, { recursive: true });
fs.mkdirSync(destination, { recursive: true });
const modules = path.join(root, ".tmp", "directory-browser", "node_modules");
const react = pathToFileURL(path.join(modules, "react/umd/react.development.js")).href;
const reactDom = pathToFileURL(path.join(modules, "react-dom/umd/react-dom.development.js")).href;
const base = `*{box-sizing:border-box}html,body{margin:0;background:#11151b;color:#e8edf4;font:17px 'Segoe UI',sans-serif}body{padding:32px 38px}h1{font-size:30px;letter-spacing:-.6px;font-weight:650;margin:0 0 8px}p{margin:0;color:#aeb8c7;line-height:1.5}small{font-size:13px;color:#8f9bab}.eyebrow{font-size:12px;letter-spacing:1.6px;color:#8db7ef;margin-bottom:12px;font-weight:600}.grid{display:grid;gap:22px;margin-top:26px}.panel{border:1px solid #3c4552;border-radius:14px;background:#1e1e1e;overflow:hidden}.bar{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:17px 18px;border-bottom:1px solid #333b47;font-size:15px}.tag{font-size:12px;color:#b6cef1;border:1px solid #3c5270;background:#15243b;border-radius:5px;padding:3px 7px}.rows{padding:12px}.row{display:flex;align-items:center;gap:10px;height:47px;padding:0 9px;border-radius:6px;min-width:0}.row:nth-child(odd){background:#25282e}.title{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:16px}.row-main{display:flex;align-items:center;gap:8px;flex:1;min-width:0}.count{padding:8px 21px 16px;font-size:13px;color:#929ca9}.caption{font-size:14px;color:#aeb8c7;margin-top:10px}.bottom{margin-top:22px;padding:16px 20px;display:flex;justify-content:space-between;align-items:center;gap:18px}.footer{margin-top:20px;font-size:12px;color:#8390a2}kbd{display:inline-block;border:1px solid #526075;border-bottom-width:3px;background:#242c38;border-radius:6px;padding:6px 10px;font:600 15px 'Segoe UI',sans-serif;color:#eff4fc}.card{padding:22px}.card h2{font-size:20px;margin:0 0 17px}.hint{font-size:14px;color:#aeb8c7;margin-top:18px}.editor{margin-top:19px;padding:14px;border:1px solid #414a57;border-radius:8px;background:#17191d;font:13px/1.7 Consolas,monospace;white-space:pre-wrap;color:#e0e7f0}.link{color:#75beff;text-decoration:underline}.viewer{display:flex;align-items:center;gap:13px;margin-top:19px;padding:14px;border:1px solid #414a57;border-radius:8px;background:#17191d}.play{height:38px;width:48px;background:#173e76;border-radius:6px;display:grid;place-items:center}.bubble{background:${DEFAULTS.background};border:${DEFAULTS.borderWidth} solid ${DEFAULTS.borderColor};border-radius:${DEFAULTS.borderRadius};padding:14px 16px;font-size:16px;line-height:1.5}${PIN_STYLE}`;

const management = `<!doctype html><html lang="en"><meta charset="utf-8"><style>${base}</style>
<div class="eyebrow">CODEX UI CUSTOMIZER · FEATURE PREVIEW</div><h1>Keep the right conversations close</h1>
<p>Switch between all folders and your current workspace. Pin the chats you return to.</p><div id="app"></div>
<div class="footer">Illustration with sample data. UI controls use the extension's actual components.</div>
<script src="${react}"></script><script src="${reactDom}"></script><script>
const jsx=(type,props)=>React.createElement(type,props);
const rows=[
{key:'signin',conversation:{conversationId:'signin',hostId:'local',cwd:'/workspace/api-service',title:'Fix sign-in redirect'}},
{key:'release',conversation:{conversationId:'release',hostId:'local',cwd:'/workspace/web-app',title:'Release checklist'}},
{key:'colors',conversation:{conversationId:'colors',hostId:'local',cwd:'/workspace/web-app',title:'Update color tokens'}},
{key:'schema',conversation:{conversationId:'schema',hostId:'local',cwd:'/workspace/api-service',title:'Review API schema'}}];
const data={threadIds:['release','schema'],threadIdsByHostId:{local:['release','schema']}};
const nativePins=()=>({data,hostFor:()=> 'local',canChange:()=>true,set:async()=>true});
const pins=(${createConversationPins.toString()})(React,jsx,nativePins,false);
const projects={workspace:{rootPaths:['/workspace/web-app']}};
const makeScope=mode=>(${createHeaderDirectoryFilter.toString()})(React,jsx,()=>projects,{getItem:()=>mode,setItem(){}},window,'en',pins);
const all=makeScope('all'),cwd=makeScope('directory');
function Row({item,scope}){const suffix=scope.useFolderSuffix(item.conversation);return jsx('div',{'data-cuc-pin-row':item.key,className:'row',children:[jsx('div',{key:'title',className:'row-main',children:[jsx('span',{key:'text',className:'title',children:item.conversation.title}),jsx('span',{key:'folder',children:suffix})]}),jsx(pins.Button,{key:'pin',row:item.conversation})]})}
function Pane({scope,subtitle}){const visible=scope.useMerged(rows);return jsx('div',{children:[jsx('section',{key:'panel',className:'panel',children:[jsx('div',{key:'bar',className:'bar',children:[jsx('strong',{key:'title',children:'Chat history'}),jsx(scope.Controls,{key:'scope'})]}),jsx('div',{key:'rows',className:'rows',children:visible.map(item=>jsx(Row,{key:item.key,item,scope}))}),jsx('div',{key:'count',className:'count',children:visible.length+' conversations'})]}),jsx('p',{key:'caption',className:'caption',children:subtitle})]})}
function App(){return jsx(React.Fragment,{children:[jsx('div',{key:'grid',className:'grid',style:{gridTemplateColumns:'1fr 1fr'},children:[jsx(Pane,{key:'all',scope:all,subtitle:'all · Folder labels show where each chat belongs.'}),jsx(Pane,{key:'cwd',scope:cwd,subtitle:'cwd · Only web-app chats, including its pins.'})]}),jsx('section',{key:'active',className:'panel bottom',children:[jsx('div',{key:'title',children:[jsx('small',{key:'label',children:'OPEN CONVERSATION'}),jsx('div',{key:'name',style:{marginTop:'4px'},children:'Release checklist'})]}),jsx('div',{key:'action',style:{display:'flex',gap:'14px',alignItems:'center'},children:[jsx('span',{key:'hint',style:{color:'#aeb8c7',fontSize:'14px'},children:'Pin or unpin without leaving the chat'}),jsx(pins.Button,{key:'pin',row:rows[1].conversation,header:true})]})]})]})}
ReactDOM.createRoot(document.getElementById('app')).render(jsx(App,{}));
</script></html>`;

const utilities = `<!doctype html><html lang="en"><meta charset="utf-8"><style>${base}</style>
<div class="eyebrow">CODEX UI CUSTOMIZER · EVERYDAY EDITING</div><h1>Small improvements, throughout your work</h1>
<div class="grid" style="grid-template-columns:1fr 1fr 1fr">
<section class="panel card"><h2>Your message style</h2><div class="bubble">Review the release notes.</div><p style="margin-top:17px;font-size:15px">I'll check the changes.</p><p class="hint">Adjust the background, border and corners of your messages.</p></section>
<section class="panel card"><h2>Paste plain text</h2><div><kbd>Ctrl</kbd> <kbd>Shift</kbd> <kbd>V</kbd></div><div class="editor">**Keep Markdown literal**<br>No rich formatting.</div><p class="hint">Paste clipboard text only.<br>Normal Ctrl+V stays available.</p></section>
<section class="panel card"><h2>Open file links <span class="tag">Optional</span></h2><div style="padding:8px 0"><span class="link">demo.mp4</span> <span style="color:#8f9bab"> → </span> VS Code</div><div class="viewer"><div class="play">▶</div><div style="font-size:14px">Default editor<br><small>Reveal in Explorer</small></div></div><p class="hint">Use VS Code's file editor.<br>Code links keep line navigation.</p></section>
</div><div class="footer">Illustrative examples. File viewers depend on your VS Code installation.</div></html>`;

for (const [name, html, height] of [["conversations", management, 680], ["editing", utilities, 480]]) {
  const file = path.join(work, name + ".html"), output = path.join(destination, name + ".png");
  fs.writeFileSync(file, html);
  const run = spawnSync(browser, ["--headless", "--disable-gpu", "--no-first-run", "--no-default-browser-check", "--disable-breakpad", "--disable-crash-reporter", "--allow-file-access-from-files",
    "--hide-scrollbars", "--virtual-time-budget=1800", `--window-size=1080,${height}`, `--user-data-dir=${path.join(work, "profile-" + name)}`, `--screenshot=${output}`, pathToFileURL(file).href],
  { encoding: "utf8", timeout: 45000, env: { ...process.env, TEMP: work, TMP: work } });
  fs.writeFileSync(path.join(work, name + ".log"), run.stderr ?? "");
  if (run.error || run.status !== 0 || !fs.existsSync(output)) throw run.error ?? Error("Screenshot failed: " + name);
  process.stdout.write(path.relative(root, output) + "\n");
}
