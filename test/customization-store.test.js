"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const { fork } = require("node:child_process");
const { once } = require("node:events");
const { CustomizationStore } = require("../customization-store");
const { STALE_MS, recoverLegacyOperationLock } = require("../operation-lock");
const { fixture } = require("./helpers/file-links");

test("the customization lock and suspension are shared with a separate Node process", async t => {
  const f = await fixture(t);
  const directory = path.join(f.root, "control");
  const child = fork(path.join(__dirname, "helpers", "customization-store-child.cjs"), [directory], {
    stdio: ["ignore", "ignore", "pipe", "ipc"], windowsHide: true,
  });
  const exited = once(child, "exit");
  try {
    const [message] = await once(child, "message");
    assert.equal(message, "locked");
    let acquired = false;
    const operation = new CustomizationStore({ directory }).withLock(async control => {
      acquired = true;
      return control.read();
    });
    await new Promise(resolve => setTimeout(resolve, 40));
    assert.equal(acquired, false);
    child.send("release");
    assert.equal(await operation, true);
    const [code] = await exited;
    assert.equal(code, 0);
  } finally {
    if (child.exitCode === null) child.kill();
    await exited;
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
  const child = fork(path.join(__dirname, "helpers", "customization-store-child.cjs"), [directory], {
    stdio: ["ignore", "ignore", "pipe", "ipc"], windowsHide: true,
  });
  const exited = once(child, "exit");
  try {
    assert.equal((await once(child, "message"))[0], "locked");
  } finally {
    child.kill("SIGKILL");
    await exited;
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
  const children = Array.from({ length: 2 }, (_, index) => {
    const child = fork(path.join(__dirname, "helpers", "customization-store-child.cjs"), [directory], {
      stdio: ["ignore", "ignore", "pipe", "ipc"], windowsHide: true,
    });
    const exited = once(child, "exit");
    const locked = once(child, "message").then(([message]) => {
      assert.equal(message, "locked"); acquired.push(index); return index;
    });
    return { child, exited, locked };
  });
  try {
    const first = await Promise.race(children.map(entry => entry.locked));
    await new Promise(resolve => setTimeout(resolve, 40));
    assert.equal(acquired.length, 1);
    children[first].child.send("release");
    const second = 1 - first;
    await children[second].locked;
    assert.equal((await children[first].exited)[0], 0);
    children[second].child.send("release");
    assert.equal((await children[second].exited)[0], 0);
  } finally {
    for (const { child } of children) if (child.exitCode === null && child.signalCode === null) child.kill();
    await Promise.all(children.map(entry => entry.exited));
  }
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
