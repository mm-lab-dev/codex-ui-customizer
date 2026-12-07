"use strict";

// Runs inside the WebView. Only reads the attributes provided by the bridge.
function mountHistoryControls(document, window, { ownedPopupOnly = false, surface = "popup", directoryFilter = true, pins: pinning = true } = {}) {
  const pinStorage = "codex-ui-customizer.history-popup.v1.pins";
  const scopeStorage = "codex-ui-customizer.history-popup.v1.scope";
  const rootSelector = "[data-cuc-history-" + surface + "]";
  const rowSelector = "[data-cuc-history-row]";
  const strings = document.documentElement.lang.toLowerCase().startsWith("ja") ? {
    scope: "履歴の表示範囲", all: "すべて", cwd: "現在のフォルダー", pin: "会話をピン留め", unpin: "ピン留めを解除",
    empty: "このフォルダーの会話はありません", error: "ピン留めを保存できませんでした。",
  } : {
    scope: "History scope", all: "All", cwd: "Current folder", pin: "Pin chat", unpin: "Unpin chat",
    empty: "No chats in this folder", error: "Could not save pins.",
  };
  let mode = "directory", activeRoot = null, pending = false, disposed = false;
  let pinError = false;
  const managedRows = new Map();
  try { if (window.localStorage.getItem(scopeStorage) === "all") mode = "all"; } catch { /* Screen-only preference. */ }

  function readPins() {
    try {
      const entries = JSON.parse(window.localStorage.getItem(pinStorage) ?? "[]");
      if (Array.isArray(entries) && entries.every(key => typeof key === "string")) return new Set(entries);
    } catch { /* Keep the original entries when storage is unavailable. */ }
    return null;
  }

  function isVisible(element) {
    return !element.closest('[hidden],[inert],[aria-hidden="true"]') && element.getClientRects().length > 0 &&
      window.getComputedStyle(element).visibility === "visible";
  }

  function findRoot() {
    if (surface === "inline") {
      const roots = [...document.querySelectorAll(rootSelector)].filter(isVisible);
      if (roots.length !== 1 || roots[0].parentElement?.closest(rootSelector)) return null;
      const toolbar = roots[0].querySelectorAll(":scope > [data-cuc-history-controls]");
      return toolbar.length === 1 ? { root: roots[0], toolbar: toolbar[0] } : null;
    }
    const search = 'input[id="recent-tasks-search"]';
    const inputs = [...document.querySelectorAll(ownedPopupOnly ? rootSelector + " " + search : search)].filter(isVisible);
    if (inputs.length !== 1) return null;
    const root = inputs[0].closest(rootSelector);
    if (!root || root.parentElement?.closest(rootSelector)) return null;
    const toolbar = root.querySelectorAll(":scope > [data-cuc-history-controls]");
    return toolbar.length === 1 ? { root, toolbar: toolbar[0] } : null;
  }

  function selectMode(next) {
    mode = next;
    try { window.localStorage.setItem(scopeStorage, mode); } catch { /* Keep the current selection. */ }
    window.dispatchEvent(new window.CustomEvent("codex-ui-customizer:history-change", { detail: { scope: mode } }));
    synchronize();
  }

  function ensureToolbar(toolbar) {
    if (toolbar.firstElementChild) return;
    const group = document.createElement("div");
    group.setAttribute("role", "group");
    group.setAttribute("aria-label", strings.scope);
    Object.assign(group.style, { display: "flex", gap: "4px", padding: "2px 8px" });
    for (const [scope, label] of directoryFilter ? [["all", strings.all], ["directory", strings.cwd]] : []) {
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.cucHistoryScope = scope;
      button.textContent = label;
      button.addEventListener("click", () => selectMode(scope));
      group.append(button);
    }
    const status = document.createElement("span");
    status.setAttribute("role", "status");
    toolbar.append(group, status);
  }

  function clearRow(row, button) {
    row.hidden = false;
    button?.remove();
    managedRows.delete(row);
  }

  function clearRoot() {
    for (const [row, button] of managedRows) clearRow(row, button);
    activeRoot?.toolbar.replaceChildren();
    activeRoot = null;
  }

  function getPinButton(row) {
    const existing = managedRows.get(row);
    const slots = row.querySelectorAll(":scope > [data-cuc-history-row-layout] > [data-cuc-history-pin-slot]");
    if (slots.length !== 1) return null;
    if (existing && existing.parentElement === slots[0]) return existing;
    existing?.remove();
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.cucHistoryPin = "";
    Object.assign(button.style, { border: "0", background: "transparent", color: "inherit", cursor: "pointer", minWidth: "24px" });
    button.addEventListener("click", event => {
      event.stopPropagation();
      const visible = findRoot();
      const key = row.dataset.cucHistoryKey;
      if (!key || !visible || visible.root !== activeRoot?.root || row.closest(rootSelector) !== visible.root ||
          [...visible.root.querySelectorAll(rowSelector)].filter(item => item.dataset.cucHistoryKey === key).length !== 1) return;
      const pins = readPins();
      if (!pins) return;
      if (pins.has(key)) pins.delete(key);
      else pins.add(key);
      try { window.localStorage.setItem(pinStorage, JSON.stringify([...pins])); pinError = false; }
      catch { pinError = true; }
      window.dispatchEvent(new window.CustomEvent("codex-ui-customizer:history-change"));
      synchronize();
    });
    slots[0].append(button);
    managedRows.set(row, button);
    return button;
  }

  function synchronize() {
    if (disposed) return;
    const next = findRoot();
    if (activeRoot && (activeRoot.root !== next?.root || activeRoot.toolbar !== next?.toolbar)) clearRoot();
    if (!next) return;
    activeRoot = next;
    const { root, toolbar } = next;
    ensureToolbar(toolbar);
    const hasWorkspace = root.dataset.cucHistoryWorkspace === "true";
    const effectiveScope = directoryFilter && hasWorkspace ? mode : "all";
    for (const button of toolbar.querySelectorAll("[data-cuc-history-scope]")) {
      button.disabled = !hasWorkspace && button.dataset.cucHistoryScope === "directory";
      const pressed = button.dataset.cucHistoryScope === effectiveScope;
      button.setAttribute("aria-pressed", String(pressed));
      button.style.background = pressed ? "#173e76" : "transparent";
      button.style.color = pressed ? "white" : "inherit";
    }
    const rows = [...root.querySelectorAll(rowSelector)].filter(row => row.closest(rootSelector) === root);
    const rowSet = new Set(rows), counts = new Map(), pins = pinning ? readPins() : new Set();
    for (const [row, button] of managedRows) if (!rowSet.has(row)) clearRow(row, button);
    for (const row of rows) {
      const key = row.dataset.cucHistoryKey;
      if (key) counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    let hidden = 0;
    for (const row of rows) {
      const exclude = effectiveScope === "directory" && row.dataset.cucHistoryMembership === "outside";
      if (exclude) hidden++;
      if (row.hidden !== exclude) row.hidden = exclude;
      const key = row.dataset.cucHistoryKey;
      if (!pinning || !key || counts.get(key) !== 1) {
        managedRows.get(row)?.remove();
        managedRows.set(row, null);
        continue;
      }
      const button = getPinButton(row);
      if (!button) continue;
      const pinned = pins?.has(key) === true;
      const label = pinned ? strings.unpin : strings.pin;
      button.setAttribute("aria-label", label);
      button.setAttribute("aria-pressed", String(pinned));
      button.title = label;
      button.disabled = !pins;
      const content = pinned ? "★" : "☆";
      if (button.textContent !== content) button.textContent = content;
    }
    const message = pinError || !pins ? strings.error : hidden > 0 && hidden === rows.length ? strings.empty : "";
    const status = toolbar.querySelector('[role="status"]');
    if (status.textContent !== message) status.textContent = message;
  }

  function schedule() {
    if (pending || disposed) return;
    pending = true;
    window.queueMicrotask(() => { pending = false; synchronize(); });
  }

  const observer = new window.MutationObserver(schedule);
  observer.observe(document.body, { subtree: true, childList: true, attributes: true,
    attributeFilter: ["id", "hidden", "aria-hidden", "inert", "data-state", "data-cuc-history-membership", "data-cuc-history-workspace", "data-cuc-history-key"] });
  function refreshStorage(event) {
    if (event.key === scopeStorage || event.key == null) {
      try { mode = window.localStorage.getItem(scopeStorage) === "all" ? "all" : "directory"; } catch { /* Keep current selection. */ }
    }
    if ([null, scopeStorage, pinStorage].includes(event.key)) schedule();
  }
  window.addEventListener("storage", refreshStorage);
  function refreshHistory(event) {
    if (event.detail?.scope) mode = event.detail.scope;
    schedule();
  }
  window.addEventListener("codex-ui-customizer:history-change", refreshHistory);
  synchronize();
  return () => {
    disposed = true;
    observer.disconnect();
    window.removeEventListener("storage", refreshStorage);
    window.removeEventListener("codex-ui-customizer:history-change", refreshHistory);
    clearRoot();
  };
}

module.exports = { mountHistoryControls };
