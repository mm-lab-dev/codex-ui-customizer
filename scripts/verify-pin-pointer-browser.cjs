"use strict";

// Trusted mouse/keyboard input is necessary here: synthetic DOM events do not
// reproduce Chromium's :hover hit-testing or :focus-visible input modality.
const fs = require("node:fs/promises");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { once } = require("node:events");
const { pathToFileURL } = require("node:url");
const root = path.resolve(__dirname, "..");
const browser = process.argv[2];
if (!browser) throw Error("Usage: node scripts/verify-pin-pointer-browser.cjs <chromium-executable>");
const directory = path.join(root, ".tmp", "pin-pointer-browser");
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

(async () => {
  await fs.mkdir(directory, { recursive: true });
  const profile = await fs.mkdtemp(path.join(directory, "profile-"));
  const html = path.join(root, ".tmp", "ide-directory-filter-browser", "check.html");
  await fs.access(html);
  const child = spawn(browser, ["--headless", "--disable-gpu", "--no-first-run", "--no-default-browser-check", "--disable-breakpad", "--disable-crash-reporter",
    "--allow-file-access-from-files", "--remote-debugging-port=0", "--window-size=800,700", `--user-data-dir=${profile}`, "about:blank"],
  { windowsHide: true, stdio: ["ignore", "ignore", "pipe"], env: { ...process.env, TEMP: directory, TMP: directory } });
  let log = "", socket, send;
  child.stderr.on("data", chunk => { log += chunk; });
  try {
    let port;
    for (let i = 0; i < 100 && !port; i++) {
      try { port = (await fs.readFile(path.join(profile, "DevToolsActivePort"), "utf8")).split("\n")[0]; }
      catch { await pause(50); }
    }
    if (!port) throw Error("Chrome debugging endpoint did not start");
    const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    socket = new WebSocket(targets.find(target => target.type === "page").webSocketDebuggerUrl);
    await new Promise((resolve, reject) => { socket.addEventListener("open", resolve, { once: true }); socket.addEventListener("error", reject, { once: true }); });
    let nextId = 0;
    const pending = new Map();
    socket.addEventListener("message", event => {
      const message = JSON.parse(event.data);
      if (!pending.has(message.id)) return;
      const { resolve, reject, timer } = pending.get(message.id);
      clearTimeout(timer); pending.delete(message.id);
      if (message.error) reject(Error(JSON.stringify(message.error))); else resolve(message.result);
    });
    send = (method, params = {}) => new Promise((resolve, reject) => {
      const id = ++nextId, timer = setTimeout(() => { pending.delete(id); reject(Error(`CDP timeout: ${method}`)); }, 5000);
      pending.set(id, { resolve, reject, timer }); socket.send(JSON.stringify({ id, method, params }));
    });
    const evaluate = async expression => {
      const value = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
      if (value.exceptionDetails) throw Error(value.exceptionDetails.exception?.description ?? value.exceptionDetails.text);
      return value.result.value;
    };
    const flush = () => evaluate("new Promise(resolve=>setTimeout(resolve,120))");
    const check = (ok, message) => { if (!ok) throw Error(message); };
    await send("Page.enable");
    await send("Page.navigate", { url: pathToFileURL(html).href });
    let outcome;
    for (let i = 0; i < 120; i++) {
      outcome = await evaluate("document.getElementById('result')?.textContent ?? ''");
      if (/^(PASS|FAIL):/.test(outcome)) break;
      await pause(50);
    }
    check(outcome?.startsWith("PASS:"), `Header harness did not pass: ${outcome}`);
    await evaluate("window.__cucTest.resetPins(['B'])"); await flush();
    const position = () => evaluate(`(()=>{const b=document.querySelector('[data-history-popup] [data-cuc-pin-id="B"]'),r=b.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}})()`);
    const inspect = () => evaluate(`(()=>{const b=document.querySelector('[data-history-popup] [data-cuc-pin-id="B"]');return{opacity:getComputedStyle(b).opacity,pinned:b.getAttribute('aria-pressed'),hover:b.closest('[data-cuc-pin-row]').matches(':hover'),keyboard:b.matches(':focus-visible'),active:document.activeElement===b,fill:b.querySelector('path').getAttribute('fill')}})()`);
    const move = (x, y) => send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
    const click = async ({ x, y }) => {
      await move(x, y);
      await send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 });
      await send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 });
      await flush();
    };
    // Unpin the first row. It moves lower while the pointer stays in place and
    // its button keeps mouse focus: neither state may keep the outline visible.
    await click(await position());
    let state = await inspect();
    check(state.pinned === "false" && !state.hover && state.opacity === "0", `Unpin/reorder left a ghost control: ${JSON.stringify(state)}`);
    await move(790, 620);
    // Saving temporarily disables the button and some Chromium versions blur
    // it. Restore focus under the real mouse modality to cover retained focus.
    await evaluate(`document.querySelector('[data-history-popup] [data-cuc-pin-id="B"]').focus()`);
    await flush(); state = await inspect();
    check(state.active && !state.keyboard && state.opacity === "0", `Mouse focus kept an unpinned control visible: ${JSON.stringify(state)}`);
    await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
    await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
    await flush();
    check(await evaluate(`(()=>{const active=document.activeElement,row=active.closest('[data-cuc-pin-row]');return !!row&&active.matches(':focus-visible')&&getComputedStyle(row.querySelector('[data-cuc-pin-control]')).opacity==='1'})()`), "Keyboard focus did not reveal the pin");
    const point = await position(); await move(point.x, point.y); await flush(); state = await inspect();
    check(state.hover && state.opacity === "1" && state.fill === "none", "Trusted row hover did not reveal an outline");
    await move(790, 620); await flush(); state = await inspect();
    check(!state.hover && state.opacity === "0", "Outline remained after actual pointer departure");
    await click(await position()); await move(790, 620); await flush(); state = await inspect();
    check(state.pinned === "true" && state.opacity === "1" && state.fill === "currentColor", "Pinned control did not stay visible");
    // Destroy the document and every React/query cache, then read through the
    // modeled host applicationState service into a genuinely fresh runtime.
    await send("Page.navigate", { url: pathToFileURL(html).href + "?restart=1#restart=B" });
    let restarted;
    for (let i = 0; i < 120; i++) {
      restarted = await evaluate("document.getElementById('result')?.textContent ?? ''");
      if (restarted?.includes("fresh document/runtime") || restarted?.startsWith("FAIL:")) break;
      await pause(50);
    }
    check(restarted?.startsWith("PASS: fresh document/runtime"), `Persisted pin was lost after document restart: ${restarted}`);
    const result = "PASS: trusted unpin/reorder; no ghost pin from mouse focus; keyboard focus; hover/leave; filled pins; persisted pin restored after full document/runtime restart with empty native cache";
    await fs.writeFile(path.join(directory, "result.txt"), result + "\n");
    const screenshot = await send("Page.captureScreenshot", { format: "png" });
    await fs.writeFile(path.join(directory, "preview.png"), Buffer.from(screenshot.data, "base64"));
    process.stdout.write(result + "\n");
  } finally {
    if (send) { try { await send("Browser.close"); } catch { /* Browser can close the channel before its reply. */ } }
    socket?.close();
    if (child.exitCode === null) {
      await Promise.race([once(child, "exit"), pause(1500)]);
      if (child.exitCode === null) child.kill();
    }
    await fs.writeFile(path.join(directory, "browser.log"), log);
  }
})().catch(error => { process.stderr.write(error.stack + "\n"); process.exitCode = 1; });
