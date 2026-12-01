"use strict";

const fs = require("node:fs/promises");
const path = require("node:path");
const os = require("node:os");
const { randomUUID } = require("node:crypto");
const { AsyncLocalStorage } = require("node:async_hooks");
const { setTimeout: wait } = require("node:timers/promises");
const lockfile = require("proper-lockfile");
const nativeFs = require("node:fs");

// Fixed protocol settings for every resource and extension process. A lease is
// an advisory lock; unsupported/shared filesystems are not a safety guarantee.
const STALE_MS = 30000, UPDATE_MS = 5000;
const scope = new AsyncLocalStorage();
const progressScope = new AsyncLocalStorage();
const localTails = new Map();
const lost = file => Object.assign(new Error(`Customization lock ownership was lost: ${file}. Further writes are stopped; retry the operation.`), { code: "ECOMPROMISED" });
// birthtime may fall back to changing ctime on Unix filesystems. Use stable
// filesystem identity plus an independent per-acquisition token instead.
const identity = stat => `${stat.dev}:${stat.ino}`;

async function inspectOperationLock(directory) {
  const file = path.join(directory, "operation.lock");
  let stat;
  try { stat = await fs.lstat(file); } catch (error) {
    if (error.code === "ENOENT") return { state: "free", file };
    return { state: "unknown", file, reason: error.message };
  }
  if (!stat.isDirectory()) {
    let owner;
    if (stat.isFile()) try { owner = JSON.parse(await fs.readFile(file, "utf8")); } catch { /* Diagnostic only. */ }
    return { state: "legacy", file, owner, reason: "Legacy lock has no verified host identity; automatic removal is disabled." };
  }
  let owner;
  try {
    const value = JSON.parse(await fs.readFile(`${file}.owner.json`, "utf8"));
    if (value.identity === identity(stat)) owner = value;
  } catch { /* Ownership metadata is diagnostic, never proof of exclusivity. */ }
  return { state: "lease", file, owner, updatedAt: stat.mtime.toISOString(), stale: Date.now() - stat.mtimeMs > STALE_MS };
}

async function assertOperationLock() {
  for (const check of scope.getStore() ?? []) await check();
}

async function recoverLegacyOperationLock(directory, { confirmedLocal = false, onWait, onAcquired } = {}) {
  if (!confirmedLocal) throw new Error("Legacy recovery requires confirmation that storage is local to this host and other VS Code windows are closed.");
  return withOperationLock(path.join(directory, "legacy-recovery"), async () => {
    const file = path.join(directory, "operation.lock");
    const status = await inspectOperationLock(directory);
    if (status.state === "free") return false;
    if (status.state !== "legacy") throw new Error("The lock is not a legacy file; recovery was refused.");
    const stat = await fs.lstat(file);
    if (!stat.isFile()) throw new Error("Legacy lock is not a regular file; recovery was refused.");
    try {
      await fs.lstat(`${file}.recovery`);
      throw new Error("An older recovery guard exists; recovery was refused.");
    } catch (error) { if (error.code !== "ENOENT") throw error; }
    const source = await fs.readFile(file, "utf8");
    let owner;
    try { owner = JSON.parse(source); } catch { throw new Error("Legacy lock owner is unreadable; recovery was refused."); }
    if (!Number.isSafeInteger(owner?.pid) || owner.pid <= 0) throw new Error("Legacy lock PID is invalid; recovery was refused.");
    const confirmExited = () => {
      try { process.kill(owner.pid, 0); } catch (error) {
        if (error.code === "ESRCH") return;
        throw new Error("Legacy lock owner could not be checked; recovery was refused.");
      }
      throw new Error("Legacy lock owner is still running; recovery was refused.");
    };
    confirmExited();
    await assertOperationLock();
    const current = await fs.lstat(file);
    if (!current.isFile() || identity(current) !== identity(stat) || await fs.readFile(file, "utf8") !== source) throw new Error("Legacy lock changed during recovery; retry.");
    confirmExited();
    await fs.unlink(file);
    return true;
  }, { onWait, onAcquired });
}

async function withOperationLock(directory, operation, options = {}) {
  await fs.mkdir(directory, { recursive: true });
  const key = await fs.realpath(directory), previous = localTails.get(key);
  if (previous) options.onWait?.({ state: "local" });
  const next = (previous ?? Promise.resolve()).catch(() => {}).then(() => acquireLease(key, operation, options));
  localTails.set(key, next);
  const cleanup = () => { if (localTails.get(key) === next) localTails.delete(key); };
  void next.then(cleanup, cleanup);
  return next;
}

async function acquireLease(directory, operation, { lockTimeoutMs = 35000, retryMs = 100,
  onWait = progressScope.getStore()?.onWait ?? (() => {}), onAcquired = progressScope.getStore()?.onAcquired ?? (() => {}) } = {}) {
  await fs.mkdir(directory, { recursive: true });
  const file = path.join(directory, "operation.lock"), deadline = Date.now() + lockTimeoutMs;
  let release, compromised, ownIdentity, leaseAcquired = false, ownerWritten = false;
  const leaseId = randomUUID();
  const lockFs = Object.create(nativeFs);
  // Check directory identity before the library's release/exit cleanup.
  lockFs.rmdir = (target, callback) => {
    if (target !== file || !leaseAcquired) return nativeFs.rmdir(target, callback);
    if (ownIdentity == null) return callback(lost(file));
    nativeFs.lstat(target, (error, stat) => {
      if (error || identity(stat) !== ownIdentity) return callback(lost(file));
      if (!ownerWritten) return nativeFs.rmdir(target, callback);
      nativeFs.readFile(`${file}.owner.json`, "utf8", (readError, source) => {
        if (readError) return callback(lost(file));
        try { if (JSON.parse(source).leaseId !== leaseId) return callback(lost(file)); }
        catch { return callback(lost(file)); }
        nativeFs.rmdir(target, callback);
      });
    });
  };
  lockFs.rmdirSync = target => {
    if (target === file && leaseAcquired && (ownIdentity == null || identity(nativeFs.lstatSync(target)) !== ownIdentity)) throw lost(file);
    if (target === file && ownerWritten && JSON.parse(nativeFs.readFileSync(`${file}.owner.json`, "utf8")).leaseId !== leaseId) throw lost(file);
    return nativeFs.rmdirSync(target);
  };
  while (!release) {
    const status = await inspectOperationLock(directory);
    if (status.state === "legacy") {
      // Keeping the old path makes old wx-based writers respect the new lock.
      // Do not silently bypass old live writers via a different v2 lock path.
      onWait(status);
      if (Date.now() >= deadline) throw new Error(`Another customization operation is still holding ${file}. ${status.reason} Open Show Target and Status for diagnostics.`);
      await wait(retryMs);
      continue;
    }
    try {
      release = await lockfile.lock(directory, { lockfilePath: file, stale: STALE_MS, update: UPDATE_MS, retries: 0, fs: lockFs,
        onCompromised: error => { compromised = error; } });
      leaseAcquired = true;
    } catch (error) {
      // An old writer may create a file after our preflight. Never unlink it.
      if (!["ELOCKED", "EEXIST", "ENOTDIR", "EPERM", "EACCES"].includes(error.code)) throw error;
      onWait(await inspectOperationLock(directory));
      if (Date.now() >= deadline) throw new Error(`Another customization operation is still holding ${file}. Open Show Target and Status for diagnostics.`);
      await wait(retryMs);
    }
  }
  const check = async () => {
    if (compromised) throw lost(file);
    let stat;
    try { stat = await fs.lstat(file); } catch { throw lost(file); }
    if (!stat.isDirectory() || identity(stat) !== ownIdentity || Date.now() - stat.mtimeMs > STALE_MS) throw lost(file);
    if (ownerWritten) {
      try { if (JSON.parse(await fs.readFile(`${file}.owner.json`, "utf8")).leaseId !== leaseId) throw lost(file); }
      catch { throw lost(file); }
    }
    if (compromised) throw lost(file);
  };
  const parents = scope.getStore() ?? [];
  try {
    ownIdentity = identity(await fs.lstat(file));
    await check();
    const temporary = `${file}.owner-${randomUUID()}.tmp`;
    try {
      await fs.writeFile(temporary, JSON.stringify({ schema: 1, hostname: os.hostname(), pid: process.pid,
        createdAt: new Date().toISOString(), identity: ownIdentity, leaseId }), { flag: "wx", mode: 0o600 });
      await check();
      await fs.rename(temporary, `${file}.owner.json`);
      ownerWritten = true;
    } finally { await fs.rm(temporary, { force: true }); }
    onAcquired();
    return await scope.run([...parents, check], () => progressScope.run({ onWait, onAcquired }, async () => {
      await assertOperationLock();
      const result = await operation();
      await assertOperationLock();
      return result;
    }));
  } finally {
    // Release cancels heartbeat timers even after a check failed. The fs adapter
    // above prevents its unlink step (including exit cleanup) touching a successor.
    try { await release(); } catch (error) {
      if (!compromised && error.code !== "ECOMPROMISED") throw error;
    }
  }
}

module.exports = { withOperationLock, inspectOperationLock, assertOperationLock, recoverLegacyOperationLock, STALE_MS };
