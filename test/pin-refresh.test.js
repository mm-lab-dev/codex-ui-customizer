"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { createPinRefresh } = require("../src/features/history/runtime/pin-refresh");

test("one refresh subscription updates both consumers and skips hidden polling", async () => {
  const window = new EventTarget(), document = new EventTarget();
  document.visibilityState = "visible";
  let poll, reads = 0, value = false, changes = 0;
  window.setInterval = callback => { assert.equal(poll, undefined); poll = callback; return 1; };
  window.clearInterval = () => { poll = undefined; };
  const state = createPinRefresh({ window, document, read: async () => { reads++; return value; }, decode: data => ({ data }) });
  const first = state.subscribe(() => { changes++; }), second = state.subscribe(() => { changes++; });
  await state.refresh();
  assert.equal(reads, 1);
  value = true;
  poll();
  await state.refresh();
  assert.deepEqual(state.getSnapshot(), { data: true });
  document.visibilityState = "hidden";
  poll();
  assert.equal(reads, 2);
  document.visibilityState = "visible";
  document.dispatchEvent(new Event("visibilitychange"));
  await state.refresh();
  assert.equal(reads, 3);
  assert.equal(changes, 4);
  first();
  assert.ok(poll);
  second();
  assert.equal(poll, undefined);
});

test("save confirmation waits for a new read even if the background read failed", async () => {
  let reject, reads = 0;
  const previous = new Promise((_, fail) => { reject = fail; });
  const state = createPinRefresh({
    read: () => ++reads === 1 ? previous : true,
    decode: data => ({ data }), window: {}, document: {},
  });
  const inFlight = state.refresh();
  const confirmed = state.refresh({ afterPending: true });
  reject(new Error("temporary read failure"));
  await assert.rejects(inFlight, /temporary/);
  assert.equal(await confirmed, true);
  assert.deepEqual(state.getSnapshot(), { data: true });
});
