"use strict";

const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { createHash, randomUUID } = require("node:crypto");
const { withOperationLock, inspectOperationLock, assertOperationLock } = require("./operation-lock");

// Each physical extensions directory shares its suspension state and a lock
// covering both CSS and JavaScript. This also works across extension processes.
class CustomizationStore {
  constructor({ getExtension, directory, lockTimeoutMs = 35000, retryMs = 100 }) {
    Object.assign(this, { getExtension, directoryOverride: directory, lockTimeoutMs, retryMs });
  }

  async directory() {
    if (this.directoryOverride) return this.directoryOverride;
    const extension = this.getExtension();
    let identity = extension ? await fs.realpath(path.dirname(extension.extensionPath)) : "codex-not-installed";
    if (process.platform === "win32") identity = identity.toLowerCase();
    const key = createHash("sha256").update(identity).digest("hex").slice(0, 24);
    return path.join(os.homedir(), ".codex", "codex-ui-customizer", "control", key);
  }

  async inspectLock() { return inspectOperationLock(await this.directory()); }

  async readState() {
    const file = path.join(await this.directory(), "state.json");
    let source;
    try { source = await fs.readFile(file, "utf8"); } catch (error) {
      if (error.code === "ENOENT") return null;
      throw error;
    }
    const state = JSON.parse(source);
    if (state.schema !== 1 || typeof state.suspended !== "boolean") throw new Error(`Invalid customization state: ${file}`);
    return state.suspended;
  }

  async withLock(operation, callbacks = {}) {
    const directory = await this.directory();
    return withOperationLock(directory, async () => {
      const file = path.join(directory, "state.json");
      const read = () => this.readState();
      const write = async suspended => {
        const temporary = path.join(directory, `state-${randomUUID()}.tmp`);
        try {
          await assertOperationLock();
          await fs.writeFile(temporary, JSON.stringify({ schema: 1, suspended }) + "\n", { flag: "wx", mode: 0o600 });
          await assertOperationLock();
          await fs.rename(temporary, file);
        } finally {
          await fs.rm(temporary, { force: true });
        }
      };
      return await operation({ read, write });
    }, { lockTimeoutMs: this.lockTimeoutMs, retryMs: this.retryMs, ...callbacks });
  }
}

module.exports = { CustomizationStore };
