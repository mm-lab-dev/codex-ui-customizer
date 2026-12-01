"use strict";

// Serialized into the WebView. Storage is supplied by Codex applicationState,
// which the IDE host implements with its persistent global state service.
function createPersistentPinState() {
  const key = "codex-ui-customizer.pins.v1";
  const validRow = row => typeof row?.hostId === "string" && row.hostId.length > 0 &&
    typeof row.conversationId === "string" && row.conversationId.length > 0;
  function decode(value) {
    if (value == null) return [];
    if (value.schema !== 1 || !Array.isArray(value.pins) || !value.pins.every(validRow)) throw Error("Invalid persisted pin state");
    return value.pins;
  }
  function read(value) {
    try {
      const pins = decode(value), threadIds = [], threadIdsByHostId = Object.create(null);
      for (const row of pins) {
        if (!threadIds.includes(row.conversationId)) threadIds.push(row.conversationId);
        const list = threadIdsByHostId[row.hostId] ?? (threadIdsByHostId[row.hostId] = []);
        if (!list.includes(row.conversationId)) list.push(row.conversationId);
      }
      return { data: { threadIds, threadIdsByHostId } };
    } catch { return { error: true }; }
  }
  function update(value, row, pinned) {
    if (!validRow(row)) throw Error("Invalid pin identity");
    const pins = decode(value).filter(pin => pin.hostId !== row.hostId || pin.conversationId !== row.conversationId);
    if (pinned) pins.push({ hostId: row.hostId, conversationId: row.conversationId });
    return { schema: 1, pins };
  }
  function has(value, row) {
    return decode(value).some(pin => pin.hostId === row.hostId && pin.conversationId === row.conversationId);
  }
  function clear(value) {
    decode(value);
    return { schema: 1, pins: [] };
  }
  return { key, read, update, has, clear, validRow };
}

module.exports = { createPersistentPinState };
