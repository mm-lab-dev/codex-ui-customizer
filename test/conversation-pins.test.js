"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { createConversationPins } = require("../src/features/history/runtime/conversation-pins");
const { createHeaderDirectoryFilter } = require("../src/features/history/adapters/directory-filter-header");

function setup({ data = { threadIds: [] }, set = async () => true, storage = new Map() } = {}) {
  const rows = { a: { conversationId: "a", hostId: "local", cwd: "/a" }, b: { conversationId: "b", hostId: "local", cwd: "/b" } };
  let pinsData = data, roots = ["/a"];
  const React = { useMemo: fn => fn(), useSyncExternalStore: (_, snapshot) => snapshot() };
  const jsx = (type, props) => ({ type, props });
  const native = () => ({ data: pinsData, hostFor: () => "local", canChange: row => row.hostId === "local", set });
  const pins = createConversationPins(React, jsx, native, true);
  const directory = createHeaderDirectoryFilter(React, jsx, () => ({ workspace: { rootPaths: roots } }),
    { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value) }, { addEventListener() {} }, "ja", pins);
  return { rows, pins, directory, storage, update: value => { pinsData = value; }, roots: value => { roots = value; } };
}

test("native pins are host-aware, including duplicate conversation IDs", () => {
  const r = setup();
  const data = { threadIds: ["a"], threadIdsByHostId: { remote: ["a"] } };
  assert.equal(r.pins.isPinned(r.rows.a, data), false);
  assert.equal(r.pins.isPinned({ ...r.rows.a, hostId: "remote" }, data), true);
  assert.equal(r.pins.isPinned(r.rows.a, { threadIds: ["a"] }), true);
  assert.equal(r.pins.isPinned({ ...r.rows.a, hostId: "remote" }, { threadIds: ["a"] }, () => "remote"), true);
  assert.equal(r.pins.isPinned(undefined, data), false);
});

test("stable pin partition preserves native order and directory filtering", () => {
  const r = setup({ data: { threadIds: ["b"] } });
  const items = [{ key: "a", conversation: r.rows.a }, { key: "b", conversation: r.rows.b }, { key: "pending", pendingWorktree: { hostId: "local", sourceWorkspaceRoot: "/a" } }];
  assert.deepEqual(r.pins.useOrdered(items).map(item => item.key), ["b", "a", "pending"]);
  assert.equal(r.pins.useOrdered(items)[0].__cucPinned, true);
  assert.equal(items[1].__cucPinned, undefined);
  assert.deepEqual(r.directory.useMerged(items).map(item => item.key), ["a", "pending"]);
  r.directory.Controls().props.children[0].props.onClick();
  assert.deepEqual(r.directory.useMerged(items).map(item => item.key), ["b", "a", "pending"]);
  r.update({ threadIds: [] });
  assert.deepEqual(r.directory.useMerged(items).map(item => item.key), ["a", "b", "pending"]);
});

test("pin button delegates to the native action, prevents navigation and serializes duplicate clicks", async () => {
  let resolve, calls = 0;
  const r = setup({ set: async (row, pinned) => { calls++; assert.equal(row.conversationId, "a"); assert.equal(pinned, true); return new Promise(done => { resolve = done; }); } });
  const button = r.pins.Button({ row: r.rows.a }).props.children[0];
  let prevented = 0, stopped = 0;
  const event = { preventDefault() { prevented++; }, stopPropagation() { stopped++; } };
  const pending = button.props.onClick(event);
  await button.props.onClick(event);
  assert.equal(calls, 1);
  assert.equal(r.pins.Button({ row: r.rows.a }).props.children[0].props.disabled, true);
  resolve(true); await pending;
  assert.equal(r.pins.Button({ row: r.rows.a }).props.children[0].props.disabled, false);
  assert.equal(prevented, 2); assert.equal(stopped, 2);
});

test("failed native writes show an error and leave the query's pin state authoritative", async () => {
  const r = setup({ set: async () => false });
  await r.pins.Button({ row: r.rows.a }).props.children[0].props.onClick({ preventDefault() {}, stopPropagation() {} });
  const rendered = r.pins.Button({ row: r.rows.a });
  assert.equal(rendered.props.children[0].props["aria-pressed"], false);
  assert.equal(rendered.props.children[1].props.role, "alert");
  r.update({ threadIds: ["a"] });
  assert.equal(r.pins.Button({ row: r.rows.a }).props.children[0].props["aria-pressed"], true);
});

test("all/cwd highlights the selected toggle and keeps folder labels inline", () => {
  const r = setup();
  const controls = r.directory.Controls();
  assert.equal(controls.props.role, "group");
  assert.deepEqual(controls.props.children.map(button => button.props.children), ["all", "cwd"]);
  assert.equal(controls.props.children[1].props["aria-pressed"], true);
  assert.equal(controls.props.children[1].props["data-selected"], true);
  assert.notEqual(controls.props.children[0].props.style.background, controls.props.children[1].props.style.background);
  assert.equal(controls.props.children[1].props.style.background, "#173e76");
  assert.notEqual(controls.props.children[0].props.style.fontWeight, controls.props.children[1].props.style.fontWeight);
  controls.props.children[0].props.onClick();
  const suffix = r.directory.useFolderSuffix({ ...r.rows.a, cwd: "/work/" + "長いフォルダー".repeat(100) }, null);
  assert.equal(suffix.props.style.maxWidth, "120px");
  assert.equal(suffix.props.children[1].props.style.whiteSpace, "nowrap");
  assert.equal(suffix.props.children[1].props.style.textOverflow, "ellipsis");
  r.roots([]);
  const empty = r.directory.Controls();
  assert.equal(empty.props.children[0].props["aria-pressed"], true);
  assert.equal(empty.props.children[1].props.disabled, true);
});

test("header pins stay visible and share the list pin appearance", () => {
  const r = setup();
  const unpinned = r.pins.Button({ row: r.rows.a, header: true }).props.children[0];
  assert.equal(unpinned.props["data-cuc-pin-header"], true);
  assert.equal(unpinned.props["data-cuc-pin-control"], undefined);
  assert.equal(unpinned.props["aria-pressed"], false);
  assert.equal(unpinned.props.style.background, "transparent");
  r.update({ threadIds: ["a"] });
  const pinned = r.pins.Button({ row: r.rows.a, header: true }).props.children[0];
  assert.equal(pinned.props["aria-pressed"], true);
  assert.equal(pinned.props.style.background, "transparent");
  const list = r.pins.Button({ row: r.rows.a }).props.children[0];
  assert.deepEqual(pinned.props.style, list.props.style);
  assert.deepEqual(pinned.props.children, list.props.children);
  r.update({ threadIds: [] });
  const released = r.pins.Button({ row: r.rows.a, header: true }).props.children[0];
  assert.equal(released.props["data-cuc-pin-header"], true);
  assert.equal(released.props["data-cuc-pin-control"], undefined);
  assert.equal(released.props.disabled, false);
});

test("pin visibility is delegated to CSS, with outline and filled SVG states", () => {
  const r = setup();
  const idle = r.pins.Button({ row: r.rows.a }).props.children[0];
  assert.equal(idle.props["data-cuc-pin-control"], "");
  assert.equal(idle.props.style.opacity, undefined);
  assert.equal(idle.props.style.pointerEvents, undefined);
  assert.equal(idle.props.children.type, "svg");
  assert.equal(idle.props.children.props.children[0].props.fill, "none");
  r.update({ threadIds: ["a"] });
  const pinned = r.pins.Button({ row: r.rows.a }).props.children[0];
  assert.equal(pinned.props["aria-pressed"], true);
  assert.equal(pinned.props.children.props.children[0].props.fill, "currentColor");
});
