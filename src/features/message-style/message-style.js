"use strict";

const fs = require("node:fs/promises");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { assertOperationLock } = require("../../customization/operation-lock");
const { unsupportedStructureMessage } = require("../../compatibility/compatibility-message");
const { discoverCssTargets, rewriteInlineStyle } = require("./css-targets");
const { DEFAULTS, sanitizeStyleConfig } = require("./style");
const { PIN_STYLE } = require("../history/runtime/pin-style");

const START_MARKER = "/* codex-ui-customizer:start */";
const END_MARKER = "/* codex-ui-customizer:end */";
const BACKUP_SUFFIX = ".codex-ui-customizer.bak";

function createMessageStyle(vscode, { getExtension, log, getOutput }) {
  function getConfig() {
    const config = vscode.workspace.getConfiguration("codexUiCustomizer");
    return {
      autoApply: config.get("autoApply", true),
      ...sanitizeStyleConfig({
        background: config.get("userMessage.background", DEFAULTS.background),
        borderColor: config.get("userMessage.borderColor", DEFAULTS.borderColor),
        borderWidth: config.get("userMessage.borderWidth", DEFAULTS.borderWidth),
        borderRadius: config.get("userMessage.borderRadius", DEFAULTS.borderRadius),
      }),
    };
  }

  function getStyleBlock() {
    const c = getConfig();

    return [
      START_MARKER,
      '[data-user-message-bubble="true"] {',
      `  background: ${c.background} !important;`,
      `  border: ${c.borderWidth} solid ${c.borderColor} !important;`,
      `  border-radius: ${c.borderRadius} !important;`,
      "}",
      PIN_STYLE,
      END_MARKER,
    ].join("\n");
  }

  function stripExistingPatch(content) {
    let result = content;

    while (true) {
      const start = result.indexOf(START_MARKER);
      if (start === -1) break;

      const end = result.indexOf(END_MARKER, start);
      if (end === -1) break;

      result =
        result.slice(0, start).trimEnd() +
        result.slice(end + END_MARKER.length);
    }

    return result;
  }

  async function atomicWrite(file, content, expected) {
    const temp = `${file}.codex-ui-${randomUUID()}.tmp`;
    try {
      await assertOperationLock();
      await fs.writeFile(temp, content, { flag: "wx", encoding: "utf8" });
      await assertOperationLock();
      if (expected !== undefined && await fs.readFile(file, "utf8") !== expected)
        throw new Error("WebView HTML changed before the stylesheet could be updated.");
      await fs.rename(temp, file);
    } finally { await fs.rm(temp, { force: true }); }
  }

  async function ensureBackup(file, original) {
    const backup = `${file}${BACKUP_SUFFIX}`;

    try {
      await fs.access(backup);
    } catch {
      await assertOperationLock();
      await fs.writeFile(backup, original, "utf8");
      log(`Backup created: ${backup}`);
    }
  }

  async function restoreBackupIfPresent(file) {
    const backup = `${file}${BACKUP_SUFFIX}`;

    try {
      const [backupContent, currentContent] = await Promise.all([
        fs.readFile(backup, "utf8"),
        fs.readFile(file, "utf8"),
      ]);
      const withoutPatch = stripExistingPatch(currentContent);

      if (withoutPatch.trimEnd() === backupContent.trimEnd()) {
        await atomicWrite(file, backupContent);
        log(`Restored backup: ${file}`);
        await assertOperationLock();
        await fs.unlink(backup).catch(error => { error.changed = true; throw error; });
        return true;
      }

      if (withoutPatch !== currentContent) {
        const cleaned = withoutPatch.trimEnd() + "\n";
        await atomicWrite(file, cleaned);
        log(`Preserved newer CSS changes while removing customization: ${file}`);
        await assertOperationLock();
        await fs.unlink(backup).catch(error => { error.changed = true; throw error; });
        return true;
      }

      await assertOperationLock();
      await fs.unlink(backup);
      log(`Discarded stale backup without changing current CSS: ${backup}`);
      return false;
    } catch (error) {
      if (error && error.code === "ENOENT") {
        return false;
      }
      throw error;
    }
  }

  async function getCodexCssFiles() {
    const codex = getExtension();

    if (!codex) {
      throw new Error(
        `OpenAI Codex extension "openai.chatgpt" was not found in this extension host. ` +
        "On Remote-SSH, install this extension on the same SSH host as Codex."
      );
    }

    const assetsDir = path.join(codex.extensionPath, "webview", "assets");
    let detected;
    try {
      detected = await discoverCssTargets(codex.extensionPath);
    } catch (error) {
      if (error.code === "UNSUPPORTED_CSS_STRUCTURE") {
        error.message = unsupportedStructureMessage("CSS customization", codex.packageJSON?.version, error.message);
      }
      throw error;
    }
    const cssSource = detected.inline ? "one managed WebView style" : `${detected.cssFiles.length} linked stylesheet(s)`;
    log(`Detected Codex ${codex.packageJSON?.version ?? "unknown"}: ${cssSource} in ${detected.htmlFile}`);
    return { codex, assetsDir, ...detected };
  }

  async function reconcileInlineStyle(file, style) {
    const original = await fs.readFile(file, "utf8");
    const next = rewriteInlineStyle(original, style);
    if (next !== original) await atomicWrite(file, next, original);
    return { state: style == null ? "unapplied" : "applied", changed: next !== original, reason: "Managed style in the WebView HTML." };
  }

  async function applyPatch() {
    const target = await getCodexCssFiles();

    const style = getStyleBlock();
    if (target.inline) return reconcileInlineStyle(target.htmlFile, style);
    let changed = 0;

    for (const file of target.cssFiles) {
      try {
        const original = await fs.readFile(file, "utf8");
        const withoutPatch = stripExistingPatch(original).trimEnd();
        const patched = `${withoutPatch}\n\n${style}\n`;

        if (patched !== original) {
          await ensureBackup(file, original);
          await atomicWrite(file, patched);
          changed++;
          log(`Patched: ${file}`);
        }
      } catch (error) {
        error.changed = changed > 0;
        throw error;
      }
    }

    const host = vscode.env.remoteName ?? "local";
    log(
      `Apply complete on ${host}: ${changed}/${target.cssFiles.length} file(s) changed.`
    );

    return { state: "applied", changed: changed > 0, reason: `${changed}/${target.cssFiles.length} CSS file(s) changed.` };
  }

  async function removePatch() {
    const target = await getCodexCssFiles();
    if (target.inline) return reconcileInlineStyle(target.htmlFile, null);
    let changed = 0;
    let restored = 0;

    for (const file of target.cssFiles) {
      try {
        if (await restoreBackupIfPresent(file)) {
          changed++;
          restored++;
          continue;
        }

        const original = await fs.readFile(file, "utf8");
        const cleaned = stripExistingPatch(original).trimEnd() + "\n";

        if (cleaned !== original) {
          await atomicWrite(file, cleaned);
          changed++;
          log(`Removed patch markers: ${file}`);
        }
      } catch (error) {
        error.changed = error.changed === true || changed > 0;
        throw error;
      }
    }

    log(`CSS removed from ${changed} file(s); restored ${restored} backup(s).`);
    return { state: "unapplied", changed: changed > 0, reason: `${changed} CSS file(s) cleaned; ${restored} backup(s) restored.` };
  }

  async function showTarget() {
    const target = await getCodexCssFiles();
    const host = vscode.env.remoteName ?? "local";
    const channel = getOutput();

    channel.appendLine(`Extension host: ${host}`);
    channel.appendLine(`Codex extension: ${target.codex.id}`);
    channel.appendLine(`Codex version: ${target.codex.packageJSON?.version ?? "unknown"}`);
    channel.appendLine(`Codex path: ${target.codex.extensionPath}`);
    channel.appendLine(`Assets path: ${target.assetsDir}`);
    channel.appendLine(`Reference HTML: ${target.htmlFile}`);
    if (target.inline) {
      const html = await fs.readFile(target.htmlFile, "utf8");
      const state = rewriteInlineStyle(html, null) === html ? "unapplied" : rewriteInlineStyle(html, getStyleBlock()) === html ? "applied" : "outdated";
      const reason = "Managed style in the WebView HTML.";
      channel.appendLine(`CSS: ${state}; ${reason}`);
      return { state, reason };
    }
    channel.appendLine('Detection: explicit <link rel="stylesheet"> references (HTML order)');
    channel.appendLine("CSS targets:");
    for (const { file, href } of target.targets) {
      channel.appendLine(`- ${href} -> ${file}`);
    }
    let patched = 0, current = 0;
    for (const file of target.cssFiles) {
      const content = await fs.readFile(file, "utf8");
      if (content.includes(START_MARKER)) patched++;
      if (content === `${stripExistingPatch(content).trimEnd()}\n\n${getStyleBlock()}\n`) current++;
    }
    const state = current === target.cssFiles.length ? "applied" : patched === 0 ? "unapplied" : "outdated";
    const reason = `${current}/${target.cssFiles.length} CSS files match current settings; ${patched} contain customization markers.`;
    channel.appendLine(`CSS: ${state}; ${reason}`);
    return { state, reason };
  }

  return { applyCss: applyPatch, removeCss: removePatch, inspectCss: showTarget };
}

module.exports = { createMessageStyle };
