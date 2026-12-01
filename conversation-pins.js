"use strict";

// Serialized into the reviewed IDE module. The native Codex query/action supplied
// by the adapter owns persistence, optimistic updates, rollback and host identity.
function createConversationPins(React, jsx, useNativePins, japanese) {
  const listeners = new Set(), operations = new Map();
  let revision = 0;
  const subscribe = listener => { listeners.add(listener); return () => listeners.delete(listener); };
  const notify = () => { revision++; for (const listener of listeners) listener(); };
  const snapshot = () => revision;
  const text = japanese ? { pin: "会話をピン留め", unpin: "ピン留めを解除", loading: "ピン留め情報を読み込み中", readFailed: "保存済みのピン留め情報を読み込めませんでした", failed: "ピン留めを保存できませんでした。もう一度お試しください。", unavailable: "この会話の実行先を確認できないため、ピン留めできません" } :
    { pin: "Pin chat", unpin: "Unpin chat", loading: "Loading pins", readFailed: "Could not load saved pins", failed: "Could not save the pin. Try again.", unavailable: "Cannot pin this chat until its execution host is known" };
  function isPinned(row, data, hostFor) {
    if (!row?.conversationId || !data?.threadIds?.includes(row.conversationId)) return false;
    const hosts = Object.entries(data.threadIdsByHostId ?? {}).filter(([, ids]) => ids.includes(row.conversationId)).map(([host]) => host);
    if (hosts.length) return hosts.includes(row.hostId);
    return row.hostId === (hostFor?.(row.conversationId) ?? "local");
  }
  function useOrdered(items) {
    const pins = useNativePins();
    return React.useMemo(() => {
      const pinned = [], rest = [];
      for (const item of items) {
        if (isPinned(item.conversation, pins.data, pins.hostFor)) pinned.push({ ...item, __cucPinned: true });
        else rest.push(item);
      }
      return [...pinned, ...rest];
    }, [items, pins.data, pins.hostFor]);
  }
  function Button({ row, header = false }) {
    const pins = useNativePins();
    React.useSyncExternalStore(subscribe, snapshot, snapshot);
    if (!row?.conversationId) return null;
    const key = JSON.stringify([row.hostId, row.conversationId]);
    const operation = operations.get(key), busy = operation?.busy === true;
    const pinned = isPinned(row, pins.data, pins.hostFor);
    const available = pins.data != null && pins.canChange(row);
    const label = pinned ? text.unpin : text.pin;
    return jsx("span", { style: { display: "inline-flex", alignItems: "center", flexShrink: 0 }, children: [
      jsx("button", {
        key: "pin", type: "button", "aria-label": label, "aria-pressed": pinned, "aria-busy": busy,
        "data-cuc-pin-id": row.conversationId, "data-cuc-pin-control": header ? undefined : "", "data-cuc-pin-header": header, "data-cuc-pin-error": Boolean(operation?.error), title: pins.error ? text.readFailed : pins.data == null ? text.loading : !available ? text.unavailable : label,
        disabled: busy || !available, className: "no-drag",
        style: { display: "inline-flex", alignItems: "center", justifyContent: "center", width: "26px", height: "26px", padding: "2px", border: 0, borderRadius: "4px", background: "transparent", color: pinned ? "var(--vscode-textLink-foreground, #75beff)" : "inherit", cursor: busy || !available ? "default" : "pointer" },
        onClick: async event => {
          event.preventDefault(); event.stopPropagation();
          if (!available || operations.get(key)?.busy) return;
          operations.set(key, { busy: true }); notify();
          let error;
          try { if (await pins.set(row, !pinned) !== true) error = text.failed; }
          catch { error = text.failed; }
          operations.set(key, { busy: false, error }); notify();
        },
        children: jsx("svg", { "aria-hidden": true, width: 16, height: 16, viewBox: "0 0 24 24", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round", strokeLinejoin: "round", style: { transform: "rotate(35deg)" }, children: [
          jsx("path", { key: "head", d: "M9 3h6l-1 7 4 4v3H6v-3l4-4-1-7Z", fill: pinned ? "currentColor" : "none" }),
          jsx("path", { key: "stem", d: "M12 17v5", fill: "none" }),
        ] }),
      }),
      operation?.error ? jsx("span", { key: "error", role: "alert", style: { maxWidth: "160px", fontSize: "11px", color: "var(--vscode-errorForeground, #f48771)" }, children: operation.error }) : null,
    ] });
  }
  return { useOrdered, Button, isPinned };
}

module.exports = { createConversationPins };
