"use strict";

const acorn = require("acorn");
const { createHash } = require("node:crypto");
const { fingerprint } = require("../../../compatibility/structural-match");
const { visit } = require("../../../compatibility/visit");
const { mountHistoryControls } = require("../runtime/history-dom");

// Own the presentation boundary and pass only identity and folder membership.
// The existing history list owns fetching, search, navigation and ordering.
function createHistoryBridge(React, jsx, useProjects, mount, document, window, surface = "popup", { directoryFilter = true, pins = true } = {}) {
  const workspace = React.createContext([]);
  let mounts = 0, dispose;

  function normalize(value) {
    if (typeof value !== "string" || !value.trim()) return null;
    const path = value.replace(/\\/g, "/");
    const normalized = path.replace(/\/+$/, "") || "/";
    if (/^[a-z]:\//i.test(path) || path.startsWith("//")) return normalized.toLowerCase();
    return path.startsWith("/") ? normalized : null;
  }

  function membership(item, roots) {
    if (item?.kind === "remote" && roots.length) return "outside";
    const conversation = item?.conversation;
    if (!conversation || !roots.length) return "unknown";
    if (conversation.hostId !== "local") return "outside";
    const cwd = normalize(conversation.cwd);
    if (!cwd) return "unknown";
    return roots.some(root => cwd === root || cwd.startsWith(root === "/" ? root : root + "/")) ? "inside" : "outside";
  }

  function InlineList({ native: Native, props }) {
    const roots = React.useContext(workspace);
    const scopeStorage = "codex-ui-customizer.history-popup.v1.scope";
    function readScope() {
      try { return window.localStorage.getItem(scopeStorage) === "all" ? "all" : "directory"; }
      catch { return "directory"; }
    }
    const [mode, setMode] = React.useState(readScope);
    React.useEffect(() => {
      function refresh(event) {
        if (event.type === "storage" && event.key !== null && event.key !== scopeStorage) return;
        if (event.type === "storage") setMode(readScope());
        else if (event.detail?.scope) setMode(event.detail.scope);
      }
      window.addEventListener("storage", refresh);
      window.addEventListener("codex-ui-customizer:history-change", refresh);
      return () => {
        window.removeEventListener("storage", refresh);
        window.removeEventListener("codex-ui-customizer:history-change", refresh);
      };
    }, []);
    const items = React.useMemo(() => mode === "directory" && roots.length
      ? props.mergedTasks.filter(item => !directoryFilter || membership(item, roots) !== "outside")
      : props.mergedTasks, [props.mergedTasks, roots, mode]);
    return jsx(Native, { ...props, mergedTasks: items });
  }

  function PopupBody({ native: Native, props, projects }) {
    const roots = React.useMemo(() => Object.values(projects ?? {}).flatMap(project => project?.rootPaths ?? []).map(normalize).filter(Boolean), [projects]);
    React.useEffect(() => {
      if (!mounts) dispose = mount(document, window);
      mounts++;
      return () => { if (--mounts === 0) dispose(); };
    }, []);
    return jsx(workspace.Provider, { value: roots, children: jsx("div", {
      ["data-cuc-history-" + surface]: "", "data-cuc-history-workspace": String(roots.length > 0), children: [
        jsx("div", { "data-cuc-history-controls": "" }, "controls"),
        surface === "inline" ? jsx(InlineList, { native: Native, props }, "history") : jsx(Native, props, "history"),
      ],
    }) });
  }

  function Popup(props) {
    return jsx(PopupBody, { ...props, projects: useProjects() });
  }

  function Row({ item, children }) {
    const roots = React.useContext(workspace);
    const conversation = item?.conversation;
    const cloud = item?.kind === "remote";
    const host = cloud ? null : conversation?.hostId;
    const id = cloud ? item.task?.id : conversation?.conversationId ?? conversation?.id;
    const key = (cloud || typeof host === "string" && host) && typeof id === "string" && id ? JSON.stringify([host, id]) : undefined;
    return jsx("div", { "data-cuc-history-row": "", "data-cuc-history-key": key,
      "data-cuc-history-membership": key ? membership(item, roots) : "unknown", children:
      jsx("div", { "data-cuc-history-row-layout": "", style: { display: "flex", alignItems: "center", minWidth: 0 }, children: [
        jsx("div", { style: { flex: "1 1 auto", minWidth: 0 }, children }, "row"),
        pins ? jsx("span", { "data-cuc-history-pin-slot": "" }, "pin") : null,
      ] }) });
  }

  // The DOM runtime mounts controls next to the native row button.
  return { Popup, PopupWithoutWorkspace: PopupBody, Row };
}

function transformHistoricalHistory(source, catalogPath, projects, layout = {
  popup: "Rt", hash: "da0527ae6c3a54b241b29951bc8d10129ca4ddeb86a7dc329e1e0a2b94f58989",
  rows: { Ut: "item" }, react: "O", jsx: "r().jsx", useProjects: "i",
}, { directoryFilter = true, pins = true } = {}) {
  const ast = acorn.parse(source, { ecmaVersion: "latest", sourceType: "module" });
  const popup = ast.body.find(node => node.type === "FunctionDeclaration" && node.id.name === layout.popup);
  if (!popup || source.includes("__cucHistory")) throw Error("Unsupported IDE history popup.");
  const { hash, globals } = fingerprint(popup);
  if (createHash("sha256").update(JSON.stringify([hash, globals])).digest("hex") !== layout.hash)
    throw Error("Unsupported IDE history popup structure.");

  const rows = new Map();
  const at = node => source.slice(node.start, node.end);
  visit(popup, node => {
    if (node.type !== "CallExpression" || node.arguments[1]?.type !== "ObjectExpression" || node.callee.type !== "SequenceExpression") return;
    const [receiver, method] = node.callee.expressions;
    if (receiver.value !== 0 || method?.type !== "MemberExpression" || method.computed || method.object.name !== "Z" || method.property.name !== "jsx") return;
    const [component, object, key] = node.arguments;
    if (component.type !== "Identifier" || !Object.hasOwn(layout.rows, component.name)) return;
    const field = layout.rows[component.name];
    const value = object.properties.find(property => property.key?.name === field)?.value;
    const item = field === "conversationId" && value?.type === "MemberExpression" ? `{conversation:${at(value.object)}}`
      : field === "task" && value ? `{kind:"remote",task:${at(value)}}`
      : value?.type === "Identifier" ? at(value) : null;
    if (!item || !key || rows.has(component.name)) throw Error("Unsupported IDE history row boundary.");
    rows.set(component.name, [node.start, node.end, `(0,Z.jsx)(__cucHistoryGet().Row,{item:${item},children:${at(node)}},${at(key)})`]);
  });
  if (rows.size !== Object.keys(layout.rows).length) throw Error("Unsupported IDE history row boundary.");
  const edits = [[popup.id.start, popup.id.end, "__cucHistoryNativePopup"], ...rows.values()];
  let result = source;
  for (const [start, end, replacement] of edits.sort((a, b) => b[0] - a[0])) result = result.slice(0, start) + replacement + result.slice(end);
  result += `\n/* codex-ui-customizer:directory-filter:history-popup:v1 */
${directoryFilter ? `import{${projects} as __cucHistoryProjects}from ${JSON.stringify(catalogPath)};` : ""}
var __cucHistoryBridge;
function __cucHistoryGet(){
  return __cucHistoryBridge??=(${createHistoryBridge.toString()})(${layout.react}(),${layout.jsx},
    ${directoryFilter ? `()=>${layout.useProjects}(__cucHistoryProjects)` : "()=>({})"},
    (doc,win)=>(${mountHistoryControls.toString()})(doc,win,{directoryFilter:${directoryFilter},pins:${pins}}),
    document,window,"popup",{directoryFilter:${directoryFilter},pins:${pins}});
}
function ${layout.popup}(props){return (${layout.jsx})(__cucHistoryGet().Popup,{native:__cucHistoryNativePopup,props})}
`;
  acorn.parse(result, { ecmaVersion: "latest", sourceType: "module" });
  return result;
}

module.exports = { createHistoryBridge, transformHistoricalHistory };
