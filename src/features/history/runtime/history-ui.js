"use strict";

// Retain the existing all/cwd and pin components across WebView generations.
function createHistoryUI(React, jsx, makeScope, makePins, pinStyle, hooks, document, window, { directoryFilter = true, pins: pinning = true, startup = false } = {}) {
  const projects = React.createContext({});
  const startupCandidate = React.createContext(null);
  const pinKey = "codex-ui-customizer.history-popup.v1.pins";
  const listeners = new Set();
  const validRow = row => typeof row?.hostId === "string" && row.hostId.length > 0 &&
    typeof row.conversationId === "string" && row.conversationId.length > 0;
  const notify = () => { for (const listener of listeners) listener(); };
  function readSource() {
    try { return window.localStorage.getItem(pinKey) ?? "[]"; }
    catch { return undefined; }
  }
  function decode(source) {
    const keys = JSON.parse(source);
    if (!Array.isArray(keys) || !keys.every(key => typeof key === "string")) throw Error("Invalid saved pins");
    return keys;
  }
  function readData(source) {
    try {
      const threadIds = [], threadIdsByHostId = Object.create(null);
      for (const key of decode(source)) {
        const identity = JSON.parse(key);
        if (!Array.isArray(identity) || identity.length !== 2) throw Error("Invalid pin identity");
        const [hostId, conversationId] = identity;
        // Preserve cloud identities saved by older popup adapters.
        if (hostId === null && typeof conversationId === "string") continue;
        if (!validRow({ hostId, conversationId })) throw Error("Invalid pin identity");
        if (!threadIds.includes(conversationId)) threadIds.push(conversationId);
        const hostPins = threadIdsByHostId[hostId] ?? (threadIdsByHostId[hostId] = []);
        if (!hostPins.includes(conversationId)) hostPins.push(conversationId);
      }
      return { data: { threadIds, threadIdsByHostId } };
    } catch { return { data: null, error: true }; }
  }
  function write(keys) {
    try { window.localStorage.setItem(pinKey, JSON.stringify(keys)); }
    catch { return false; }
    notify();
    return true;
  }
  function set(row, pinned) {
    if (!validRow(row)) return false;
    let keys;
    try { keys = decode(readSource()); } catch { return false; }
    const key = JSON.stringify([row.hostId, row.conversationId]);
    const next = keys.filter(item => item !== key);
    if (pinned) next.push(key);
    return write(next);
  }
  function clear() {
    try { decode(readSource()); } catch { return false; }
    return write([]);
  }
  function onStorage(event) { if (event.key === null || event.key === pinKey) notify(); }
  function subscribe(listener) {
    if (!listeners.size) window.addEventListener("storage", onStorage);
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
      if (!listeners.size) window.removeEventListener("storage", onStorage);
    };
  }
  function usePins() {
    const source = React.useSyncExternalStore(subscribe, readSource, readSource);
    const saved = React.useMemo(() => readData(source), [source]);
    return { ...saved, canChange: validRow, set, clear };
  }
  const language = document.documentElement.lang;
  const startupLabel = language.toLowerCase().startsWith("ja") ? "最新の会話・次回起動時に開く候補" : "Latest chat · candidate to open at startup";
  const startupStyle = `
[data-cuc-startup-row="true"] [data-cuc-native-row] :is(.truncate,.line-clamp-1) {
  font-weight: 600 !important;
}`;
  const pins = pinning ? makePins(React, jsx, usePins, language.toLowerCase().startsWith("ja")) :
    { useOrdered: items => items, Button: () => null, Menu: () => null };
  const storage = {
    getItem(key) {
      return window.localStorage.getItem(key) ?? window.localStorage.getItem("codex-ui-customizer.history-popup.v1.scope");
    },
    setItem: (key, value) => window.localStorage.setItem(key, value),
  };
  const scope = makeScope(React, jsx, () => React.useContext(projects), storage, window, language, pins, { directoryFilter });

  function Header({ native: Native, props, workspace }) {
    return jsx(projects.Provider, { value: workspace ?? {}, children: jsx(HeaderContent, { native: Native, props }) });
  }
  function HeaderContent({ native: Native, props }) {
    const location = hooks.location(), match = hooks.match("/local/:conversationId"), query = hooks.conversations();
    const workspace = React.useContext(projects);
    const candidate = startup ? hooks.latest(query.data ?? [], workspace) : null;
    const hostId = new URLSearchParams(location.search ?? "").get("hostId");
    const id = match?.params?.conversationId;
    const candidates = (query.data ?? []).filter(row => row.conversationId === id && (hostId === null || row.hostId === hostId));
    const current = candidates.length === 1 ? candidates[0] : undefined;
    const home = hooks.isHome(location.pathname);
    return jsx(startupCandidate.Provider, { value: candidate, children: [
      jsx("style", { children: pinStyle + (startup ? startupStyle : "") }, "pin-style"),
      jsx(Native, { ...props, trailing: jsx("div", {
        className: "no-drag", style: { display: "flex", alignItems: "center", gap: "4px" }, children: [
          props.trailing,
          home ? jsx(scope.Toolbar, {}, "scope") : jsx(pins.Button, { row: current, header: true }, "current-pin"),
        ],
      }) }, "header"),
    ] });
  }
  function Popup({ native: Native, props }) {
    const home = hooks.isHome(hooks.location().pathname);
    return jsx("div", { "data-cuc-history-popup": "", style: { minWidth: 0 }, children: [
      home ? null : jsx("div", {
        style: { display: "flex", justifyContent: "flex-end", padding: "4px 8px" }, children: jsx(scope.Toolbar, {}),
      }, "scope"),
      jsx(Native, props, "history"),
    ] });
  }
  function Row({ row, children }) {
    // Native Rspack rows can ignore titleSuffix. Keep the folder in our wrapper.
    const folder = scope.useFolderSuffix(row, null);
    const candidate = React.useContext(startupCandidate);
    const marked = startup && validRow(row) && candidate?.hostId === row.hostId && candidate?.conversationId === row.conversationId;
    return jsx("div", {
      "data-cuc-pin-row": row?.conversationId, "data-cuc-history-row": "",
      "data-cuc-startup-row": marked ? "true" : undefined,
      "data-cuc-history-key": validRow(row) ? JSON.stringify([row.hostId, row.conversationId]) : undefined,
      style: { display: "flex", alignItems: "center", minWidth: 0, width: "100%" }, children: [
        marked ? jsx("span", { "data-cuc-startup-icon": "", title: startupLabel, "aria-label": startupLabel,
          role: "img", style: { flex: "0 0 3px", height: "16px", borderRadius: "2px", marginInlineEnd: "5px", backgroundColor: "#3794ff" } }, "startup") : null,
        jsx("div", { "data-cuc-native-row": "", style: { flex: 1, minWidth: 0, overflow: "hidden" },
          children }, "row"),
        folder ? jsx("span", { style: { display: "flex", minWidth: 0, maxWidth: "35%", marginInlineStart: "4px" }, children: folder }, "folder") : null,
        jsx(pins.Button, { row }, "pin"),
      ],
    });
  }
  return { Header, Popup, Row, useMerged: scope.useMerged, Empty: scope.Empty };
}

module.exports = { createHistoryUI };
