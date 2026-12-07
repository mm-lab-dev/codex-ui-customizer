"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const { startLockChild } = require("./helpers/lock-child");
const { CustomizationStore } = require("../src/customization/customization-store");
const { STALE_MS, recoverLegacyOperationLock } = require("../src/customization/operation-lock");
const { fixture } = require("./helpers/file-links");

test("the customization lock and suspension are shared with a separate Node process", async t => {
  const f = await fixture(t);
  const directory = path.join(f.root, "control");
  const child = startLockChild(directory);
  try {
    await child.locked();
    let acquired = false;
    const operation = new CustomizationStore({ directory }).withLock(async control => {
      acquired = true;
      return control.read();
    });
    await new Promise(resolve => setTimeout(resolve, 40));
    assert.equal(acquired, false);
    await Promise.all([child.finish(), operation.then(value => assert.equal(value, true))]);
  } finally {
    await child.stop();
  }
});

test("a busy lock times out without stealing the lock or changing shared state", async t => {
  const f = await fixture(t);
  const directory = path.join(f.root, "control");
  await fs.mkdir(directory);
  const lockFile = path.join(directory, "operation.lock");
  await fs.writeFile(lockFile, "busy");
  const store = new CustomizationStore({ directory, lockTimeoutMs: 30, retryMs: 5 });
  await assert.rejects(store.withLock(async control => control.write(false)), /still holding/);
  assert.equal(await fs.readFile(lockFile, "utf8"), "busy");
  await assert.rejects(fs.access(path.join(directory, "state.json")), { code: "ENOENT" });
});

test("invalid shared state fails closed and the operation lock is released", async t => {
  const f = await fixture(t);
  const directory = path.join(f.root, "control");
  await fs.mkdir(directory);
  await fs.writeFile(path.join(directory, "state.json"), '{"schema":1,"suspended":"invalid"}');
  const store = new CustomizationStore({ directory });
  await assert.rejects(store.withLock(async control => control.read()), /Invalid customization state/);
  await assert.rejects(fs.access(path.join(directory, "operation.lock")), { code: "ENOENT" });
});

async function crashedLock(t) {
  const f = await fixture(t), directory = path.join(f.root, "control");
  const child = startLockChild(directory);
  try {
    await child.locked();
  } finally {
    await child.stop();
  }
  const lock = path.join(directory, "operation.lock");
  await fs.mkdir(lock, { recursive: true });
  const old = new Date(Date.now() - STALE_MS - 2000);
  await fs.utimes(lock, old, old);
  return directory;
}

test("a terminated owner is recovered automatically without losing shared state", async t => {
  const directory = await crashedLock(t);
  const store = new CustomizationStore({ directory, lockTimeoutMs: 1000 });
  await store.withLock(async control => {
    assert.equal(await control.read(), true);
    await control.write(false);
  });
  assert.equal(await store.withLock(control => control.read()), false);
  await assert.rejects(fs.access(path.join(directory, "operation.lock")), { code: "ENOENT" });
  await assert.rejects(fs.access(path.join(directory, "operation.lock.recovery")), { code: "ENOENT" });
});

test("concurrent reclaimers never remove a new owner's operation lock", async t => {
  const directory = await crashedLock(t);
  let active = 0, maximum = 0, completed = 0;
  await Promise.all(Array.from({ length: 8 }, () => new CustomizationStore({ directory, lockTimeoutMs: 3000, retryMs: 5 }).withLock(async control => {
    active++; maximum = Math.max(maximum, active);
    try {
      await new Promise(resolve => setTimeout(resolve, 10));
      const lock = await new CustomizationStore({ directory }).inspectLock();
      assert.equal(lock.owner.pid, process.pid);
      assert.equal(await control.read(), true);
      completed++;
    } finally { active--; }
  })));
  assert.equal(maximum, 1);
  assert.equal(completed, 8);
});

test("legacy files stay protected without relying on a local PID probe", async t => {
  const f = await fixture(t), directory = path.join(f.root, "control");
  await fs.mkdir(directory);
  const lockFile = path.join(directory, "operation.lock");
  const source = JSON.stringify({ pid: process.pid, createdAt: "2000-01-01T00:00:00.000Z" });
  await fs.writeFile(lockFile, source);
  const store = new CustomizationStore({ directory, lockTimeoutMs: 25, retryMs: 5 });
  await assert.rejects(store.withLock(() => assert.fail("Live lock was stolen")), /still holding/);
  const probe = t.mock.method(process, "kill", () => assert.fail("Legacy PID cannot prove the owner is on this host"));
  try {
    await assert.rejects(store.withLock(() => assert.fail("Unverified lock was stolen")), /still holding/);
  } finally { probe.mock.restore(); }
  assert.equal(await fs.readFile(lockFile, "utf8"), source);
});

test("separate processes serialize recovery of the same terminated owner", async t => {
  const directory = await crashedLock(t), acquired = [];
  const children = [startLockChild(directory), startLockChild(directory)];
  try {
    const ready = children.map((child, index) => child.locked().then(() => { acquired.push(index); return index; }));
    const first = await Promise.race(ready);
    await new Promise(resolve => setTimeout(resolve, 40));
    assert.equal(acquired.length, 1);
    await Promise.all([children[first].finish(), ready[1 - first]]);
    await children[1 - first].finish();
  } finally {
    await Promise.all(children.map(child => child.stop()));
  }
});

async function waitForMarker(file) {
  const deadline = Date.now() + 5000;
  while (true) {
    try { await fs.access(file); return; }
    catch (error) { if (error.code !== "ENOENT") throw error; }
    if (Date.now() >= deadline) assert.fail(`Timed out waiting for ${path.basename(file)}`);
    await new Promise(resolve => setTimeout(resolve, 10));
  }
}

test("a stale observation from another process cannot remove a successor's lease", async t => {
  const directory = await crashedLock(t);
  const barrier = await fs.mkdtemp(path.join(directory, "barrier-"));
  const store = new CustomizationStore({ directory });
  const delayed = startLockChild(directory, [barrier]);
  let first;
  try {
    await waitForMarker(path.join(barrier, "observed"));
    first = startLockChild(directory);
    await first.locked();
    const before = await store.inspectLock();
    await fs.writeFile(path.join(barrier, "resume"), "");
    const delayedAcquired = delayed.locked();
    await Promise.race([
      waitForMarker(path.join(barrier, "waiting")),
      delayedAcquired.then(() => assert.fail("Delayed process acquired before the current owner released")),
    ]);
    assert.equal((await store.inspectLock()).owner.leaseId, before.owner.leaseId);
    await first.finish();
    await delayedAcquired;
    assert.notEqual((await store.inspectLock()).owner.leaseId, before.owner.leaseId);
    await delayed.finish();
  } finally {
    await Promise.all([first?.stop(), delayed.stop()]);
  }
});

test("an interrupted lease recovery guard blocks deletion of an expired lease", async t => {
  const directory = await crashedLock(t);
  const lock = path.join(directory, "operation.lock");
  const guard = `${lock}.reclaim`;
  await fs.mkdir(guard);
  const before = await fs.stat(lock, { bigint: true });
  const store = new CustomizationStore({ directory, lockTimeoutMs: 30, retryMs: 5 });
  await assert.rejects(store.withLock(() => assert.fail("Interrupted recovery was taken over")), /guarded by .*operation\.lock\.reclaim/);
  const after = await fs.stat(lock, { bigint: true });
  assert.equal(after.ino, before.ino);
  assert.equal(after.mtimeNs, before.mtimeNs);
  assert.ok((await fs.stat(guard)).isDirectory());
});

test("an interrupted recovery guard is retained rather than risking concurrent reclamation", async t => {
  const directory = await crashedLock(t), lockFile = path.join(directory, "operation.lock");
  await fs.rmdir(lockFile);
  await fs.writeFile(lockFile, JSON.stringify({ pid: 2147483647, createdAt: "2000-01-01T00:00:00.000Z" }));
  const source = await fs.readFile(lockFile, "utf8");
  await fs.writeFile(`${lockFile}.recovery`, "");
  const store = new CustomizationStore({ directory, lockTimeoutMs: 25, retryMs: 5 });
  await assert.rejects(store.withLock(() => assert.fail("Recovery guard was bypassed")), /still holding/);
  assert.equal(await fs.readFile(lockFile, "utf8"), source);
});

test("confirmed legacy recovery accepts an actually terminated owner and preserves suspension", async t => {
  const directory = await crashedLock(t), file = path.join(directory, "operation.lock");
  const owner = JSON.parse(await fs.readFile(`${file}.owner.json`, "utf8"));
  await fs.rmdir(file);
  await fs.writeFile(file, JSON.stringify({ pid: owner.pid, createdAt: owner.createdAt }));
  assert.equal(await recoverLegacyOperationLock(directory, { confirmedLocal: true }), true);
  const store = new CustomizationStore({ directory });
  assert.equal(await store.withLock(control => control.read()), true);
});
