"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const vm = require("node:vm");
const { createPersistentPinState } = require("../src/features/history/runtime/persistent-pin-state");
const { fixture } = require("./helpers/file-links");

test("persistent pins survive JSON storage and preserve separate execution hosts", () => {
  const state = createPersistentPinState(), local = { hostId: "local", conversationId: "same-id" }, remote = { ...local, hostId: "ssh:dev" };
  let saved = state.update(null, local, true);
  saved = state.update(saved, remote, true);
  saved = state.update(saved, local, true);
  assert.equal(saved.pins.length, 2);
  const fresh = createPersistentPinState(), reopened = JSON.parse(JSON.stringify(saved));
  assert.equal(fresh.has(reopened, local), true);
  assert.equal(fresh.has(reopened, remote), true);
  const query = fresh.read(reopened).data;
  assert.deepEqual(query.threadIds, ["same-id"]);
  assert.deepEqual(query.threadIdsByHostId.local, ["same-id"]);
  assert.deepEqual(query.threadIdsByHostId["ssh:dev"], ["same-id"]);
  reopened.pins = fresh.update(reopened, local, false).pins;
  assert.equal(fresh.has(reopened, local), false);
  assert.equal(fresh.has(reopened, remote), true);
});

test("invalid saved data cannot be silently overwritten", () => {
  const state = createPersistentPinState(), row = { hostId: "local", conversationId: "a" };
  for (const value of [{ schema: 2, pins: [] }, { schema: 1, pins: [{}] }, "invalid"]) {
    assert.equal(state.read(value).error, true);
    assert.throws(() => state.update(value, row, true), /Invalid persisted/);
    assert.throws(() => state.clear(value), /Invalid persisted/);
  }
  assert.throws(() => state.update(null, {}, true), /Invalid pin identity/);
  assert.deepEqual(state.read(null).data.threadIds, []);
});

test("clear removes all hosts and hidden chats in one saved value", () => {
  const state = createPersistentPinState();
  const saved = { schema: 1, pins: [
    { hostId: "local", conversationId: "hidden" },
    { hostId: "ssh:dev", conversationId: "hidden" },
  ] };
  assert.deepEqual(state.clear(saved), { schema: 1, pins: [] });
  assert.equal(saved.pins.length, 2);
  assert.deepEqual(state.clear(null), { schema: 1, pins: [] });
});

test("reviewed IDE host applicationState writes restore into a fresh service from disk", async t => {
  const f = await fixture(t), file = path.join(f.root, "host-global-state.json");
  const source = await fs.readFile(path.join(__dirname, "fixtures/codex-application-state.txt"), "utf8");
  const Service = vm.runInNewContext(`(${source})`, { ee: class {}, J: { LOCAL_PROJECTS: "local-projects", SELECTED_PROJECT: "selected-project", QUEUED_FOLLOW_UPS: "queued-follow-ups" } });
  const storage = () => ({
    get: async key => { try { return JSON.parse(await fs.readFile(file, "utf8"))[key]; } catch (error) { if (error.code === "ENOENT") return undefined; throw error; } },
    update: async (key, value) => { let state = {}; try { state = JSON.parse(await fs.readFile(file, "utf8")); } catch (error) { if (error.code !== "ENOENT") throw error; }
      state[key] = value; await fs.writeFile(file, JSON.stringify(state)); },
  });
  const helper = createPersistentPinState(), row = { hostId: "local", conversationId: "survives-restart" };
  const firstHost = new Service(storage(), {});
  const current = await firstHost.read(helper.key);
  const result = await firstHost.write(helper.key, helper.update(current.value, row, true));
  assert.equal(result.success, true);
  const restartedHost = new Service(storage(), {}), freshHelper = createPersistentPinState();
  const saved = await restartedHost.read(helper.key);
  assert.equal(freshHelper.has(saved.value, row), true);
  const failingHost = new Service({ get: storage().get, update: async () => { throw Error("Disk write failed"); } }, {});
  assert.equal((await failingHost.write(helper.key, helper.update(saved.value, row, false))).success, false);
  assert.equal(freshHelper.has((await restartedHost.read(helper.key)).value, row), true);
});
