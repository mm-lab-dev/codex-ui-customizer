"use strict";

// Serialized into the reviewed IDE module. The native Codex query/action supplied
// by the adapter owns persistence, optimistic updates, rollback and host identity.
function createConversationPins(React, jsx, useNativePins, japanese) {
  const listeners = new Set(), operations = new Map();
  let revision = 0;
  let clearing = false, clearError;
  const bulk = japanese ? { more: "会話一覧のその他の操作", clear: "ピン留めをすべて解除", confirm: "保存済みのピン留めをすべて解除しますか？ cwd・検索などの表示範囲に関係なく全件が対象です。会話は削除されません。", cancel: "キャンセル", busy: "解除中…", failed: "ピン留めをすべて解除できませんでした。もう一度お試しください。" } :
    { more: "More conversation list actions", clear: "Unpin all chats", confirm: "Unpin all saved chats? This includes every chat regardless of the cwd filter or search. Chats will not be deleted.", cancel: "Cancel", busy: "Unpinning…", failed: "Could not unpin all chats. Try again." };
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
    const operation = operations.get(key), busy = clearing || operation?.busy === true;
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
          if (!available || clearing || operations.get(key)?.busy) return;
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
  function Menu() {
    const pins = useNativePins();
    React.useSyncExternalStore(subscribe, snapshot, snapshot);
    const [phase, setPhase] = React.useState("closed");
    const root = React.useRef(null), trigger = React.useRef(null);
    const close = () => { setPhase("closed"); trigger.current?.focus(); };
    React.useEffect(() => {
      if (phase === "closed") return;
      const outside = event => { if (!root.current?.contains(event.target)) setPhase("closed"); };
      document.addEventListener("pointerdown", outside);
      return () => document.removeEventListener("pointerdown", outside);
    }, [phase]);
    const busy = clearing || [...operations.values()].some(operation => operation.busy);
    const disabled = busy || pins.error || !pins.data?.threadIds?.length;
    const buttonStyle = { border: "1px solid var(--vscode-dropdown-border, #555)", borderRadius: "4px", padding: "4px 8px", color: "inherit", background: "transparent", font: "inherit", cursor: "pointer" };
    return jsx("span", { ref: root, style: { position: "relative", display: "inline-flex", fontSize: "12px" },
      onKeyDown: event => { if (event.key === "Escape" && phase !== "closed") { event.stopPropagation(); close(); } },
      onBlur: event => { if (!event.currentTarget.contains(event.relatedTarget)) setPhase("closed"); },
      children: [
        jsx("button", { key: "trigger", ref: trigger, type: "button", "data-cuc-pin-more": "", "aria-label": bulk.more, "aria-expanded": phase !== "closed", title: bulk.more,
          style: { display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0, width: "26px", height: "26px", margin: 0, padding: "2px", border: 0, borderRadius: "4px", background: "transparent", color: "var(--vscode-descriptionForeground, #999)", cursor: "pointer" },
          onClick: () => setPhase(phase === "closed" ? "menu" : "closed"),
          children: jsx("svg", { "aria-hidden": true, width: 16, height: 16, viewBox: "0 0 24 24", fill: "currentColor", children: [6, 12, 18].map(cx => jsx("circle", { key: cx, cx, cy: 12, r: 1.5 })) }) }),
        phase !== "closed" ? jsx("span", { key: "popup", "data-cuc-pin-menu": "", style: { position: "absolute", top: "calc(100% + 4px)", right: 0, zIndex: 1000, width: phase === "confirm" ? "260px" : "210px", padding: "8px", border: "1px solid var(--vscode-dropdown-border, #555)", borderRadius: "5px", background: "var(--vscode-menu-background, #252526)", color: "var(--vscode-menu-foreground, #eee)", boxShadow: "0 4px 12px #0006", whiteSpace: "normal" }, children: [
          phase === "confirm" ? jsx("span", { key: "confirmation", style: { display: "block", marginBottom: "8px", lineHeight: "1.5" }, children: bulk.confirm }) : null,
          phase === "confirm" ? jsx("button", { key: "cancel", type: "button", autoFocus: true, style: { ...buttonStyle, marginRight: "6px" }, onClick: close, children: bulk.cancel }) : null,
          jsx("button", { key: phase, type: "button", "data-cuc-pin-menu-item": phase === "menu" ? "" : undefined, disabled: Boolean(disabled), "aria-busy": clearing,
            style: { ...buttonStyle, ...(phase === "menu" ? { display: "block", width: "100%", border: 0, textAlign: "left", margin: 0, padding: "6px 8px" } : {}), opacity: disabled ? 0.5 : 1 },
            onClick: async event => {
              event.preventDefault(); event.stopPropagation();
              if (disabled || clearing || [...operations.values()].some(operation => operation.busy)) return;
              if (phase !== "confirm") { clearError = undefined; setPhase("confirm"); return; }
              clearing = true; clearError = undefined; notify();
              try { if (await pins.clear() !== true) clearError = bulk.failed; }
              catch { clearError = bulk.failed; }
              finally { clearing = false; notify(); }
              if (!clearError) close();
            }, children: clearing ? bulk.busy : bulk.clear }),
        ] }) : null,
        clearError ? jsx("span", { key: "error", role: "alert", style: { fontSize: "11px", maxWidth: "160px", color: "var(--vscode-errorForeground, #f48771)" }, children: clearError }) : null,
      ],
    });
  }
  return { useOrdered, Button, Menu, isPinned };
}

module.exports = { createConversationPins };
