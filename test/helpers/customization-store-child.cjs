"use strict";

const { CustomizationStore } = require("../../src/customization/customization-store");
const directory = process.argv[2];
const barrier = process.argv[3];
const fs = require("node:fs");
const path = require("node:path");
const { STALE_MS } = require("../../src/customization/operation-lock");
if (barrier) {
  const lock = path.join(directory, "operation.lock");
  let paused = false;
  async function pause(file, stat) {
    if (!paused && file === lock && stat && Date.now() - stat.mtimeMs > STALE_MS) {
      paused = true;
      await fs.promises.writeFile(path.join(barrier, "observed"), "");
      while (!fs.existsSync(path.join(barrier, "resume"))) {
        await new Promise(resolve => setTimeout(resolve, 5));
      }
    }
    return stat;
  }
  const lstat = fs.promises.lstat;
  fs.promises.lstat = async (file, ...args) => pause(file, await lstat(file, ...args));
}
const released = new Promise(resolve => process.once("message", resolve));
new CustomizationStore({ directory }).withLock(async control => {
  await control.write(true);
  process.send("locked");
  await released;
}, { onWait: () => { if (barrier) fs.writeFileSync(path.join(barrier, "waiting"), ""); } }).then(() => process.disconnect()).catch(error => {
  console.error(error);
  process.exitCode = 1;
  process.disconnect();
});
