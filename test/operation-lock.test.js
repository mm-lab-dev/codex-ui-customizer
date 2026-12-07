"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const { fixture } = require("./helpers/file-links");
const { withOperationLock, inspectOperationLock, assertOperationLock, recoverLegacyOperationLock, STALE_MS } = require("../src/customization/operation-lock");

test("the directory lease excludes old wx writers and exposes host diagnostics", async t => {
  const f = await fixture(t), directory = path.join(f.root, "control");
  await withOperationLock(directory, async () => {
    await assert.rejects(fs.open(path.join(directory, "operation.lock"), "wx"), { code: "EEXIST" });
    const status = await inspectOperationLock(directory);
    assert.equal(status.state, "lease");
    assert.equal(status.owner.pid, process.pid);
    assert.equal(status.owner.hostname, require("node:os").hostname());
    await assertOperationLock();
  });
  assert.equal((await inspectOperationLock(directory)).state, "free");
});

test("replacement invalidates a lease and release preserves the successor's directory", async t => {
  const f = await fixture(t), directory = path.join(f.root, "control"), file = path.join(directory, "operation.lock");
  await assert.rejects(withOperationLock(directory, async () => {
    await fs.rename(file, `${file}.retired`);
    await fs.mkdir(file);
    await assertOperationLock();
    assert.fail("Lost owner continued");
  }), { code: "ECOMPROMISED" });
  assert.ok((await fs.lstat(file)).isDirectory());
});

test("an expired lease refuses further state writes before touching the destination", async t => {
  const f = await fixture(t), directory = path.join(f.root, "control");
  const { CustomizationStore } = require("../src/customization/customization-store");
  const store = new CustomizationStore({ directory });
  await store.withLock(control => control.write(true));
  await assert.rejects(store.withLock(async control => {
    const old = new Date(Date.now() - STALE_MS - 2000);
    await fs.utimes(path.join(directory, "operation.lock"), old, old);
    await control.write(false);
  }), { code: "ECOMPROMISED" });
  assert.equal(await store.readState(), true);
});

test("nested file-link leases also stop writes when the outer lease is lost", async t => {
  const f = await fixture(t), outer = path.join(f.root, "control"), inner = path.join(f.root, "file-links");
  await assert.rejects(withOperationLock(outer, () => withOperationLock(inner, async () => {
    const old = new Date(Date.now() - STALE_MS - 2000);
    await fs.utimes(path.join(outer, "operation.lock"), old, old);
    await assertOperationLock();
  })), { code: "ECOMPROMISED" });
  assert.equal((await inspectOperationLock(inner)).state, "free");
});

test("an active operation refreshes the lease rather than expiring during async work", async t => {
  const f = await fixture(t), directory = path.join(f.root, "control");
  await withOperationLock(directory, async () => {
    const before = (await inspectOperationLock(directory)).updatedAt;
    await new Promise(resolve => setTimeout(resolve, 5500));
    const after = await inspectOperationLock(directory);
    assert.notEqual(after.updatedAt, before);
    assert.equal(after.stale, false);
    await assertOperationLock();
  });
});

test("legacy recovery requires local-storage confirmation and refuses a running owner", async t => {
  const f = await fixture(t), directory = path.join(f.root, "control"), file = path.join(directory, "operation.lock");
  await fs.mkdir(directory);
  const source = JSON.stringify({ pid: process.pid, createdAt: new Date().toISOString() });
  await fs.writeFile(file, source);
  await assert.rejects(recoverLegacyOperationLock(directory), /requires confirmation/);
  await assert.rejects(fs.access(path.join(directory, "legacy-recovery")), { code: "ENOENT" });
  await assert.rejects(recoverLegacyOperationLock(directory, { confirmedLocal: true }), /still running/);
  assert.equal(await fs.readFile(file, "utf8"), source);
});

test("nested waits are forwarded to the enclosing operation's progress reporter", async t => {
  const f = await fixture(t), outer = path.join(f.root, "control"), inner = path.join(f.root, "file-links");
  await fs.mkdir(inner);
  await fs.writeFile(path.join(inner, "operation.lock"), "legacy");
  const reports = [];
  await withOperationLock(outer, async () => {
    await assert.rejects(withOperationLock(inner, () => assert.fail("Legacy lock was bypassed"), { lockTimeoutMs: 25, retryMs: 5 }), /still holding/);
  }, { onWait: status => reports.push(status.state) });
  assert.ok(reports.includes("legacy"));
});
