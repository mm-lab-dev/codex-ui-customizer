"use strict";

const vscode = require("vscode");
const { createMessageStyle } = require("./features/message-style/message-style");
const { installFileLinks } = require("./features/file-links/file-link-controller");
const { installCustomizations } = require("./customization/customization-controller");
const { PlainTextPasteManager } = require("./features/plain-text-paste/plain-text-paste");
const { DirectoryFilterManager } = require("./features/history/directory-filter");

const CODEX_EXTENSION_ID = "openai.chatgpt";
const OUTPUT_NAME = "Codex Customizer";

let output;
let customizations;

function getOutput() {
  if (!output) {
    output = vscode.window.createOutputChannel(OUTPUT_NAME);
  }
  return output;
}

function log(message) {
  getOutput().appendLine(`[${new Date().toISOString()}] ${message}`);
}

function activate(context) {
  log(`Activated on extension host: ${vscode.env.remoteName ?? "local"}`);
  const getExtension = () => vscode.extensions.getExtension(CODEX_EXTENSION_ID);
  const styles = createMessageStyle(vscode, { getExtension, log, getOutput });
  const fileLinks = installFileLinks(vscode, context, { log, getOutput });
  context.subscriptions.push(getOutput());
  customizations = installCustomizations(vscode, context, {
    fileLinks, plainTextPaste: new PlainTextPasteManager({ getExtension }),
    directoryFilter: new DirectoryFilterManager({ getExtension }),
    ...styles, log, getOutput,
  });
}

function deactivate() {
  customizations?.dispose();
}

module.exports = { activate, deactivate };
