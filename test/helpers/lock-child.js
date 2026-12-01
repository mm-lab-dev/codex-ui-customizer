"use strict";

const { fork } = require("node:child_process");
const { once } = require("node:events");
const path = require("node:path");

function startLockChild(directory, args = []) {
  const child = fork(path.join(__dirname, "customization-store-child.cjs"), [directory, ...args], {
    stdio: ["ignore", "ignore", "pipe", "ipc"], windowsHide: true,
  });
  let stderr = "", spawnError;
  child.stderr.setEncoding("utf8");
  child.stderr.on("data", chunk => { stderr += chunk; });
  child.on("error", error => { spawnError = error; });
  const closed = new Promise(resolve => child.once("close", (code, signal) => resolve({ code, signal })));
  const describe = ({ code, signal }) =>
    `child PID ${child.pid ?? "unknown"}, exit code ${code}, signal ${signal ?? "none"}: ${spawnError ?? (stderr.trim() || "no stderr")}`;

  const abort = new AbortController();
  const message = once(child, "message", { signal: abort.signal }).then(([value]) => ({ value }), error => ({ error }));
  const outcome = Promise.race([message, closed.then(status => ({ status }))]);
  async function locked() {
    const timer = setTimeout(() => abort.abort(), 10000);
    try {
      const result = await outcome;
      if (result.value === "locked") return;
      if (result.status) throw new Error(`Child exited before acquiring the lock (${describe(result.status)})`);
      if (result.error?.name === "AbortError") throw new Error(`Timed out waiting for the lock (${describe({ code: child.exitCode, signal: child.signalCode })})`);
      if (result.error) throw new Error(`Could not start the lock child: ${result.error.message}`, { cause: result.error });
      throw new Error(`Unexpected lock child message: ${JSON.stringify(result.value)}`);
    } finally {
      clearTimeout(timer);
      abort.abort();
    }
  }
  async function finish() {
    if (child.connected) await new Promise((resolve, reject) => child.send("release", error => error ? reject(error) : resolve()));
    const status = await closed;
    if (status.code !== 0) throw new Error(`Lock child failed (${describe(status)})`);
  }
  async function stop() {
    if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
    await closed;
  }
  return { locked, finish, stop };
}

module.exports = { startLockChild };
