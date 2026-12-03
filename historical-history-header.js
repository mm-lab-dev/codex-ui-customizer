"use strict";

const acorn = require("acorn");
const { createHash } = require("node:crypto");
const { fingerprint } = require("./structural-match");
const { visit } = require("./directory-filter-structure");
const { mountHistoryControls } = require("./history-dom");

// Own the presentation boundary and pass only identity and folder membership.
// The existing history list owns fetching, search, navigation and ordering.
function createHistoryBridge(React, jsx, useProjects, mount, document, window) {
  const workspace = React.createContext([]);
  let mounts = 0, dispose;

  function normalize(value) {
    if (typeof value !== "string" || !value.trim()) return null;
    const path = value.replace(/\\/g, "/");
    const normalized = path.replace(/\/+$/, "") || "/";
    if (/^[a-z]:\//i.test(path) || path.startsWith("//")) return normalized.toLowerCase();
    return path.startsWith("/") ? normalized : null;
  }

  function Popup({ native: Native, props }) {
    const projects = useProjects();
    const roots = React.useMemo(() => Object.values(projects ?? {}).flatMap(project => project?.rootPaths ?? []).map(normalize).filter(Boolean), [projects]);
    React.useEffect(() => {
      if (!mounts) dispose = mount(document, window);
      mounts++;
      return () => { if (--mounts === 0) dispose(); };
    }, []);
    return jsx(workspace.Provider, { value: roots, children: jsx("div", {
      "data-cuc-history-popup": "", "data-cuc-history-workspace": String(roots.length > 0), children: [
        jsx("div", { "data-cuc-history-controls": "" }, "controls"), jsx(Native, props, "history"),
      ],
    }) });
  }

  function Row({ item, children }) {
    const roots = React.useContext(workspace);
    const conversation = item?.conversation;
    const cloud = item?.kind === "remote";
    const host = cloud ? null : conversation?.hostId;
    const id = cloud ? item.task?.id : conversation?.conversationId ?? conversation?.id;
    const key = (cloud || typeof host === "string" && host) && typeof id === "string" && id ? JSON.stringify([host, id]) : undefined;
    const cwd = normalize(conversation?.cwd);
    let membership = "unknown";
    if (key && roots.length) {
      if (host !== "local") membership = "outside";
      else if (cwd) membership = roots.some(root => cwd === root || cwd.startsWith(root === "/" ? root : root + "/")) ? "inside" : "outside";
    }
    return jsx("div", { "data-cuc-history-row": "", "data-cuc-history-key": key, "data-cuc-history-membership": membership, children:
      jsx("div", { "data-cuc-history-row-layout": "", style: { display: "flex", alignItems: "center", minWidth: 0 }, children: [
        jsx("div", { style: { flex: "1 1 auto", minWidth: 0 }, children }, "row"),
        jsx("span", { "data-cuc-history-pin-slot": "" }, "pin"),
      ] }) });
  }

  // The DOM runtime mounts controls next to the native row button.
  return { Popup, Row };
}

function transformHistoricalHistory(source, catalogPath, projects, layout = {
  popup: "Rt", hash: "da0527ae6c3a54b241b29951bc8d10129ca4ddeb86a7dc329e1e0a2b94f58989",
  rows: { Ut: "item" }, react: "O", jsx: "r().jsx", useProjects: "i",
}) {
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
import{${projects} as __cucHistoryProjects}from ${JSON.stringify(catalogPath)};
var __cucHistoryBridge;
function __cucHistoryGet(){
  return __cucHistoryBridge??=(${createHistoryBridge.toString()})(${layout.react}(),${layout.jsx},()=>${layout.useProjects}(__cucHistoryProjects),(${mountHistoryControls.toString()}),document,window);
}
function ${layout.popup}(props){return (${layout.jsx})(__cucHistoryGet().Popup,{native:__cucHistoryNativePopup,props})}
`;
  acorn.parse(result, { ecmaVersion: "latest", sourceType: "module" });
  return result;
}

module.exports = { transformHistoricalHistory };
