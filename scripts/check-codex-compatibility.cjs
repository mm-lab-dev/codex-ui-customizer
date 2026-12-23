"use strict";

// Inspect official VSIX contents in a disposable workspace. Never install or
// execute downloaded Codex code; only the Customizer's own host code is run.
const fs = require("node:fs/promises");
const path = require("node:path");
const vm = require("node:vm");
const { createHash } = require("node:crypto");
const { Readable, Transform } = require("node:stream");
const { pipeline } = require("node:stream/promises");
const { createWriteStream } = require("node:fs");
const yauzl = require("yauzl");
const acorn = require("acorn");

const ROOT = path.resolve(__dirname, "..");
const TARGETS = ["win32-x64", "linux-x64", "darwin-arm64"];
const API = "https://marketplace.visualstudio.com/_apis/public/gallery/extensionquery";
const ASSET = "Microsoft.VisualStudio.Services.VSIXPackage";
const hash = value => createHash("sha256").update(value).digest("hex");
const within = (root, file) => { const relative = path.relative(root, file); return relative && !relative.startsWith(".." + path.sep) && relative !== ".." && !path.isAbsolute(relative); };

function workspacePath(...parts) {
  const result = path.resolve(ROOT, ...parts);
  if (!within(ROOT, result)) throw Error("Checker output must stay inside the repository.");
  return result;
}

function selectRelease(data, target, version = "latest") {
  if (!TARGETS.includes(target)) throw Error(`Unsupported target: ${target}`);
  if (version !== "latest" && !/^\d+\.\d+\.\d+$/.test(version)) throw Error("Expected latest or a numeric Codex version.");
  const extension = data.results?.flatMap(result => result.extensions ?? []).find(item => item.publisher?.publisherName === "openai" && item.extensionName === "chatgpt");
  if (!extension) throw Error("Official openai.chatgpt metadata is missing.");
  const releases = (extension.versions ?? []).filter(item => /^\d+\.\d+\.\d+$/.test(item.version) &&
    (version === "latest" ? !item.properties?.some(property => property.key === "Microsoft.VisualStudio.Code.PreRelease" && String(property.value).toLowerCase() === "true") : item.version === version));
  releases.sort((a, b) => { const aa = a.version.split(".").map(Number), bb = b.version.split(".").map(Number); return bb[0] - aa[0] || bb[1] - aa[1] || bb[2] - aa[2]; });
  const newest = releases[0]?.version;
  if (!newest) throw Error(`No matching ${version} Codex release was found.`);
  // A platform still being published must not silently fall back to an older build.
  const release = releases.find(item => item.version === newest && item.targetPlatform === target) ??
    releases.find(item => item.version === newest && (!item.targetPlatform || item.targetPlatform === "universal"));
  const url = release?.files?.find(file => file.assetType === ASSET)?.source;
  if (!url) throw Error(`Codex ${newest} has no ${target} VSIX yet.`);
  validateUrl(url);
  return { publisher: "openai", name: "chatgpt", version: newest, target, packageTarget: release.targetPlatform ?? "universal", lastUpdated: release.lastUpdated ?? null, url };
}

function validateUrl(value) {
  const url = new URL(value);
  if (url.protocol !== "https:" || url.username || url.password || !(url.hostname === "marketplace.visualstudio.com" || url.hostname.endsWith(".vsassets.io"))) throw Error("Unexpected Marketplace asset URL.");
}

async function request(url, options = {}) {
  validateUrl(url);
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetch(url, { ...options, signal: AbortSignal.timeout(120000) });
      validateUrl(response.url);
      if (!response.ok) throw Error(`Marketplace HTTP ${response.status}`);
      return response;
    } catch (error) {
      if (attempt === 2) throw error;
      await new Promise(resolve => setTimeout(resolve, 500 * (attempt + 1)));
    }
  }
}

async function resolveRelease(target, version) {
  const response = await request(API, { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json;api-version=7.2-preview.1" },
    body: JSON.stringify({ filters: [{ criteria: [{ filterType: 7, value: "openai.chatgpt" }], pageNumber: 1, pageSize: 1 }], assetTypes: [ASSET], flags: 1 | 2 | 16 | 128 }) });
  return selectRelease(await response.json(), target, version);
}

async function fileHash(file) {
  const digest = createHash("sha256");
  for await (const chunk of require("node:fs").createReadStream(file)) digest.update(chunk);
  return digest.digest("hex");
}

async function checkerHash() {
  const files = ["package.json", "package-lock.json", "scripts/check-codex-compatibility.cjs"];
  const runtime = await fs.readdir(path.join(ROOT, "src"), { recursive: true, withFileTypes: true });
  for (const entry of runtime) {
    if (entry.isFile() && /\.(?:js|json)$/.test(entry.name))
      files.push(path.relative(ROOT, path.join(entry.parentPath, entry.name)).split(path.sep).join("/"));
  }
  const digest = createHash("sha256");
  for (const file of files.sort()) { digest.update(file); digest.update(await fs.readFile(path.join(ROOT, file))); }
  return digest.digest("hex");
}

async function download(release, file) {
  try { await fs.access(file); return; } catch (error) { if (error.code !== "ENOENT") throw error; }
  const response = await request(release.url);
  let bytes = 0;
  const limit = new Transform({ transform(chunk, _, callback) {
    bytes += chunk.length;
    callback(bytes > 1024 * 1024 * 1024 ? Error("VSIX exceeds the 1 GiB download limit.") : null, chunk);
  } });
  const temporary = file + ".download";
  try {
    await pipeline(Readable.fromWeb(response.body), limit, createWriteStream(temporary, { flags: "wx" }));
    await fs.rename(temporary, file);
  } finally { await fs.rm(temporary, { force: true }); }
}

function selectedEntry(name) {
  return name === "extension/package.json" || name === "extension.vsixmanifest" ||
    /^extension\/(?!node_modules\/)[\w./-]+\.(?:c?js|mjs)$/.test(name) ||
    /^extension\/webview\/[\w./-]+\.(?:css|html)$/.test(name);
}

async function extractVsix(file, directory) {
  if (!within(ROOT, path.resolve(directory))) throw Error("VSIX extraction must stay inside the repository.");
  const archive = await new Promise((resolve, reject) => yauzl.open(file, { lazyEntries: true, autoClose: true }, (error, zip) => error ? reject(error) : resolve(zip)));
  await fs.mkdir(directory, { recursive: true });
  const names = new Set();
  let total = 0, entries = 0;
  try {
    await new Promise((resolve, reject) => {
      archive.on("error", reject);
      archive.on("end", resolve);
      archive.on("entry", entry => {
        void (async () => {
          if (++entries > 50000) throw Error("Too many VSIX entries.");
          const name = entry.fileName;
          if (name.includes("\\") || name.split("/").includes("..") || name.startsWith("/") || /^[a-z]:/i.test(name)) throw Error("Unsafe VSIX entry path.");
          if ((entry.externalFileAttributes >>> 16 & 0xf000) === 0xa000) throw Error("VSIX symlinks are not accepted.");
          if (!selectedEntry(name)) { archive.readEntry(); return; }
          if (names.has(name)) throw Error(`Duplicate VSIX entry: ${name}`);
          names.add(name);
          total += entry.uncompressedSize;
          if (entry.uncompressedSize > 128 * 1024 * 1024 || total > 768 * 1024 * 1024) throw Error("VSIX inspection data exceeds size limits.");
          const output = path.resolve(directory, name);
          if (!within(directory, output)) throw Error("VSIX entry escapes extraction root.");
          await fs.mkdir(path.dirname(output), { recursive: true });
          const input = await new Promise((resolve, reject) => archive.openReadStream(entry, (error, stream) => error ? reject(error) : resolve(stream)));
          await pipeline(input, createWriteStream(output, { flags: "wx" }));
          archive.readEntry();
        })().catch(reject);
      });
      archive.readEntry();
    });
  } finally { archive.close(); }
  return path.join(directory, "extension");
}

async function validatePackage(extensionRoot, release) {
  const metadata = JSON.parse(await fs.readFile(path.join(extensionRoot, "package.json"), "utf8"));
  if (metadata.publisher !== "openai" || metadata.name !== "chatgpt" || metadata.version !== release.version) throw Error("Downloaded VSIX identity/version does not match Marketplace metadata.");
  if (typeof metadata.main !== "string" || !within(extensionRoot, path.resolve(extensionRoot, metadata.main))) throw Error("Invalid Codex main entry.");
  await fs.access(path.resolve(extensionRoot, metadata.main));
  const manifest = await fs.readFile(path.join(extensionRoot, "../extension.vsixmanifest"), "utf8");
  const identity = manifest.match(/<Identity\b[^>]*>/)?.[0];
  if (!identity || !/\bPublisher="openai"/.test(identity) || !identity.includes(`Version="${release.version}"`)) throw Error("VSIX manifest identity/version mismatch.");
  const target = identity.match(/\bTargetPlatform="([^"]+)"/)?.[1] ?? "universal";
  if (target !== release.packageTarget) throw Error(`VSIX target mismatch: expected ${release.packageTarget}, got ${target}`);
  return metadata;
}

async function treeHashes(root) {
  const result = {}, files = [];
  async function walk(directory) {
    for (const entry of (await fs.readdir(directory, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
      const file = path.join(directory, entry.name);
      if (entry.isDirectory()) await walk(file);
      else if (entry.isFile()) files.push([path.relative(root, file).split(path.sep).join("/"), file]);
      else throw Error("Unexpected non-file in isolated extension.");
    }
  }
  await walk(root);
  // Large Codex builds contain thousands of small chunks. Hash with bounded
  // concurrency, but preserve traversal order for exact JSON comparisons.
  for (let offset = 0; offset < files.length; offset += 32) {
    const batch = await Promise.all(files.slice(offset, offset + 32).map(async ([relative, file]) => [relative, await fileHash(file)]));
    for (const [relative, hash] of batch) result[relative] = hash;
  }
  return result;
}

function loadCustomizer(extensionRoot, metadata, storageRoot, settings) {
  const commands = new Map(), messages = [], disposables = [];
  const noop = () => {};
  const event = () => ({ dispose: noop });
  const state = new Map();
  const vscode = {
    env: { language: "en", remoteName: undefined }, ProgressLocation: { Notification: 15, Window: 10 },
    workspace: { getConfiguration: () => ({ get: (key, fallback) => settings[key] ?? fallback }), onDidChangeConfiguration: event },
    extensions: { getExtension: () => ({ id: "openai.chatgpt", extensionPath: extensionRoot, packageJSON: metadata }), onDidChange: event },
    commands: { registerCommand: (name, fn) => { commands.set(name, fn); return event(); }, executeCommand: async () => {} },
    window: { createOutputChannel: () => ({ appendLine: line => messages.push(line), clear: noop, show: noop, dispose: noop }),
      showInformationMessage: async () => undefined, showWarningMessage: async () => undefined, showErrorMessage: message => messages.push(message),
      withProgress: async (_, fn) => fn({ report: noop }) },
  };
  const sandbox = { module: { exports: {} }, require: name => {
    if (name === "vscode") return vscode;
    if (name === "./features/history/directory-filter") return { DirectoryFilterManager: class extends require("../src/features/history/directory-filter").DirectoryFilterManager {
      constructor(options) { super({ ...options, storageRoot: path.join(storageRoot, "directory") }); }
    } };
    if (name === "./features/plain-text-paste/plain-text-paste") return { PlainTextPasteManager: class extends require("../src/features/plain-text-paste/plain-text-paste").PlainTextPasteManager {
      constructor(options) { super({ ...options, storageRoot: path.join(storageRoot, "paste") }); }
    } };
    if (name === "./features/file-links/file-link-controller") return { installFileLinks: (api, context, options) => require("../src/features/file-links/file-link-controller").installFileLinks(api, context, {
      ...options, managerOptions: { storageRoot: path.join(storageRoot, "links"), legacyRoot: path.join(storageRoot, "legacy") },
    }) };
    if (name === "./customization/customization-controller") return { installCustomizations: (api, context, options) => require("../src/customization/customization-controller").installCustomizations(api, context, {
      ...options, delay: 1e9, stateStoreOptions: { directory: path.join(storageRoot, "control") },
    }) };
    return name.startsWith("./") ? require(path.join(ROOT, "src", name)) : require(name);
  } };
  return fs.readFile(path.join(ROOT, "src", "extension.js"), "utf8").then(source => {
    vm.runInNewContext(source, sandbox, { filename: "customizer-extension.js" });
    sandbox.module.exports.activate({ subscriptions: disposables, globalState: { get: key => state.get(key), update: async (key, value) => state.set(key, value) } });
    return { commands, messages, dispose: () => { for (const disposable of disposables) disposable?.dispose?.(); } };
  });
}

async function verifyGenerated(extensionRoot, metadata, { directory, pins, startup, header, paste }) {
  const getExtension = () => ({ extensionPath: extensionRoot, packageJSON: metadata });
  if (paste) {
    const manager = new (require("../src/features/plain-text-paste/plain-text-paste").PlainTextPasteManager)({ getExtension });
    const entry = await manager.target();
    const source = await fs.readFile(entry.file, "utf8");
    acorn.parse(source, { ecmaVersion: "latest", sourceType: "module" });
    if (!source.includes("codex-ui-customizer:plain-text-paste:start")) throw Error("Plain-text paste was not generated.");
  }
  if (!header) return;
  const { DirectoryFilterManager } = require("../src/features/history/directory-filter");
  const manager = new DirectoryFilterManager({ getExtension });
  // Only resolve paths; never use this manager's default backup location.
  const target = await manager.target({ validateCatalog: false, discoverDependencies: false });
  const modules = new Map();
  for (const asset of target.targets ?? [target]) {
    const source = await fs.readFile(asset.file, "utf8");
    const ast = acorn.parse(source, { ecmaVersion: "latest", sourceType: "module" });
    for (const node of ast.body.filter(node => node.type === "ImportDeclaration" && node.specifiers.some(spec => spec.local.name.startsWith("__cuc")))) {
      const file = await fs.realpath(path.resolve(path.dirname(asset.file), node.source.value));
      if (!within(extensionRoot, file)) throw Error("Generated import escapes isolated extension.");
      if (!modules.has(file)) {
        const tree = acorn.parse(await fs.readFile(file, "utf8"), { ecmaVersion: "latest", sourceType: "module" });
        modules.set(file, new Set(tree.body.filter(item => item.type === "ExportNamedDeclaration").flatMap(item => item.specifiers.map(spec => spec.exported.name))));
      }
      for (const spec of node.specifiers) if (spec.local.name.startsWith("__cuc") && !modules.get(file).has(spec.imported.name)) throw Error(`Missing generated native binding: ${spec.imported.name}`);
    }
    if (startup !== source.includes("startup-chat:v1")) throw Error("Generated header does not match the startup chat setting.");
    if (target.rspack && (directory || pins) !== source.includes("history-popup:v1")) throw Error("Generated Rspack header does not match the history popup setting.");
  }
}

async function checkExtension(extensionRoot, metadata, storageRoot) {
  if (!within(ROOT, await fs.realpath(extensionRoot)) || !within(ROOT, path.resolve(storageRoot))) throw Error("Compatibility checks must use isolated repository paths.");
  const { discoverWebview } = require("../src/webview/webview-layout");
  const layout = await discoverWebview(extensionRoot).then(({ kind, entryCount }) => ({ kind, entryCount }),
    error => ({ kind: "unknown", reason: error.message }));
  const baseline = await treeHashes(extensionRoot), checks = [], messages = [];
  const modes = [
    { name: "combined", directory: true, pins: true, startup: true },
    { name: "directory-and-pins", directory: true, pins: true, startup: false },
    { name: "directory-and-startup", directory: true, pins: false, startup: true },
    { name: "pins-and-startup", directory: false, pins: true, startup: true },
    { name: "directory-only", directory: true, pins: false, startup: false },
    { name: "pins-only", directory: false, pins: true, startup: false },
    { name: "startup-only", directory: false, pins: false, startup: true },
  ];
  for (const mode of modes) {
    const settings = { autoApply: false, "fileLinks.enabled": true, "plainTextPaste.enabled": true,
      "directoryFilter.enabled": mode.directory, "pins.enabled": mode.pins, "startupChat.enabled": mode.startup };
    const host = await loadCustomizer(extensionRoot, metadata, storageRoot, settings);
    try {
      const applied = await host.commands.get("codexUiCustomizer.apply")();
      if (!applied) throw Error("Apply did not return a status.");
      for (const feature of ["css", "fileLinks", "plainTextPaste", "directoryFilter", "pins", "startupChat"]) {
        const status = applied[feature];
        const selected = feature === "directoryFilter" ? mode.directory : feature === "pins" ? mode.pins : feature === "startupChat" ? mode.startup : true;
        checks.push({ mode: mode.name, feature: feature === "directoryFilter" ? "header/directory" : feature === "startupChat" ? "header/startup" : feature,
          ok: selected ? ["applied", "reload-pending", "official"].includes(status?.state) : status?.state === "unapplied",
          state: status?.state ?? "missing", reason: status?.reason ?? "No status returned." });
      }
      const directory = mode.directory && ["applied", "reload-pending"].includes(applied.directoryFilter?.state);
      const pins = mode.pins && ["applied", "reload-pending"].includes(applied.pins?.state);
      const startup = mode.startup && ["applied", "reload-pending"].includes(applied.startupChat?.state);
      const header = directory || pins || startup;
      const paste = ["applied", "reload-pending"].includes(applied.plainTextPaste?.state);
      if (header || paste) {
        await verifyGenerated(extensionRoot, metadata, { ...mode, directory, pins, startup, header, paste });
        checks.push({ mode: mode.name, feature: "generated-code", ok: true, state: "valid", reason: "Generated modules parse and checked imports resolve." });
      }
      const installed = await treeHashes(extensionRoot);
      const again = await host.commands.get("codexUiCustomizer.apply")();
      const idempotent = again && !again.changed && JSON.stringify(installed) === JSON.stringify(await treeHashes(extensionRoot));
      checks.push({ mode: mode.name, feature: "idempotence", ok: Boolean(idempotent), state: idempotent ? "unchanged" : "changed", reason: "Repeated Apply must leave every extension file unchanged." });
    } catch (error) {
      checks.push({ mode: mode.name, feature: "generation", ok: false, state: "error", reason: error.message });
    } finally {
      try {
        await host.commands.get("codexUiCustomizer.remove")();
        const restored = JSON.stringify(baseline) === JSON.stringify(await treeHashes(extensionRoot));
        checks.push({ mode: mode.name, feature: "restoration", ok: restored, state: restored ? "exact" : "mismatch", reason: "Remove must restore all inspected extension files byte-for-byte." });
      } finally { messages.push(...host.messages); host.dispose(); }
    }
    if (checks.at(-1)?.feature === "restoration" && !checks.at(-1).ok) break;
  }
  return { checks, messages, layout };
}

async function diagnostics(extensionRoot, reportRoot) {
  const assets = path.join(extensionRoot, "webview/assets"), inventory = [];
  for (const name of await fs.readdir(assets)) {
    if (!/^(?:app-initial|header)-[\w-]+\.js$/.test(name)) continue;
    const source = await fs.readFile(path.join(assets, name), "utf8");
    try {
      const ast = acorn.parse(source, { ecmaVersion: "latest", sourceType: "module" });
      inventory.push({ file: name, sha256: hash(source), imports: ast.body.filter(node => node.type === "ImportDeclaration").map(node => ({ file: node.source.value, names: node.specifiers.map(spec => [spec.imported?.name, spec.local.name]) })),
        exports: ast.body.filter(node => node.type === "ExportNamedDeclaration").flatMap(node => node.specifiers.map(spec => [spec.local.name, spec.exported.name])),
        functions: ast.body.filter(node => node.type === "FunctionDeclaration").map(node => ({ name: node.id.name, sha256: hash(source.slice(node.start, node.end)) })) });
      if (name.startsWith("header-") && source.includes("recent-tasks-search")) await fs.writeFile(path.join(reportRoot, name), source);
    } catch (error) { inventory.push({ file: name, sha256: hash(source), parseError: error.message }); }
  }
  await fs.writeFile(path.join(reportRoot, "structure.json"), JSON.stringify(inventory, null, 2));
}

const cell = value => String(value ?? "").replace(/[<>]/g, char => char === "<" ? "&lt;" : "&gt;").replace(/\|/g, "\\|").replace(/[\r\n]/g, " ").slice(0, 1500);
function compareReport(report, previous) {
  const baseline = previous?.state === "compatible" && previous.target === report.target ? previous : null;
  const sameLayout = report.layout && baseline?.layout
    ? report.layout.kind === baseline.layout.kind && report.layout.entryCount === baseline.layout.entryCount : null;
  const changes = [];
  if (Array.isArray(baseline?.checks) && Array.isArray(report.checks)) {
    const byCheck = new Map((report.checks ?? []).map(check => [JSON.stringify([check.mode, check.feature]), check]));
    for (const check of baseline.checks ?? []) {
      const key = JSON.stringify([check.mode, check.feature]), current = byCheck.get(key);
      if (current?.state !== check.state || current?.ok !== check.ok)
        changes.push({ mode: check.mode, feature: check.feature, before: check.state, after: current?.state ?? null });
      byCheck.delete(key);
    }
    for (const check of byCheck.values())
      changes.push({ mode: check.mode, feature: check.feature, before: null, after: check.state });
  }
  const failed = report.checks?.find(check => !check.ok);
  const firstFailure = failed ? { phase: "feature-check", ...failed }
    : report.error ? { phase: report.phase, state: report.state, reason: report.error } : null;
  return {
    ...report,
    comparison: {
      baseline: baseline ? { version: baseline.version, checkedAt: baseline.checkedAt, layout: baseline.layout } : null,
      versionChanged: baseline && report.version ? report.version !== baseline.version : null,
      layoutChanged: sameLayout === null ? null : !sameLayout,
      checksCompared: Array.isArray(baseline?.checks) && Array.isArray(report.checks),
      changes,
    },
    firstFailure,
  };
}

const layoutLabel = layout => layout ? `${cell(layout.kind)}${layout.entryCount == null ? "" : ` (${layout.entryCount} entries)`}` : "unavailable";
function summary(report) {
  const { baseline, layoutChanged, checksCompared, changes = [] } = report.comparison ?? {};
  const failure = report.firstFailure;
  return `## Codex compatibility: ${cell(report.target)}\n\n` +
    `Codex: **${cell(report.version ?? "unresolved")}** · Result: **${cell(report.state)}**\n\n` +
    `WebView layout: ${layoutLabel(report.layout)}\n\n` +
    (baseline ? `Last successful check: **${cell(baseline.version)}** · ${layoutLabel(baseline.layout)}${layoutChanged ? " → " + layoutLabel(report.layout) : ""}\n\n`
      : "No successful baseline available for this target.\n\n") +
    (failure ? `First failure: **${cell(failure.phase)}**${failure.feature ? ` (${cell(failure.mode)} / ${cell(failure.feature)})` : ""} · ${cell(failure.reason)}\n\n` : "") +
    (changes.length ? "Checks changed since last success:\n\n" +
      changes.map(change => `- ${cell(change.mode)} / ${cell(change.feature)}: ${cell(change.before ?? "not run")} → ${cell(change.after ?? "not run")}\n`).join("") + "\n"
      : checksCompared ? "Check results match the last successful run.\n\n" : "") +
    (report.reused ? `Reused successful check from ${cell(report.checkedAt)} (same VSIX SHA-256 and checker fingerprint).\n\n` : "") +
    `VSIX SHA-256: \`${report.vsixSha256 ?? "unavailable"}\`\n\n` +
    `| Mode | Feature | Result | Details |\n|---|---|---|---|\n` +
    (report.checks ?? []).map(check => `| ${cell(check.mode)} | ${cell(check.feature)} | ${check.ok ? "PASS" : "FAIL"} | ${cell(check.reason)} |`).join("\n") +
    (report.error ? `\n\n${cell(report.error)}` : "") +
    "\n\nThese are static compatibility and isolated Apply/Remove checks. They do not validate live VS Code UI, restart behavior, or an SSH connection.\n";
}

async function saveReport(directory, raw, baseline) {
  const report = compareReport(raw, baseline);
  await fs.mkdir(directory, { recursive: true });
  await fs.writeFile(path.join(directory, "report.json"), JSON.stringify(report, null, 2));
  await fs.writeFile(path.join(directory, "summary.md"), summary(report));
}

function reusable(previous, input) {
  return previous?.state === "compatible" && ["version", "target", "vsixSha256", "checkerSha256"].every(key => previous[key] === input[key]);
}

async function main(args = process.argv.slice(2)) {
  const phase = ["resolve", "download", "check"].includes(args[0]) ? args.shift() : "run";
  const option = (name, fallback) => { const index = args.indexOf(name); return index < 0 ? fallback : args[index + 1]; };
  const target = option("--target", process.env.CODEX_COMPAT_TARGET ?? "linux-x64");
  let requested = option("--version", process.env.CODEX_COMPAT_VERSION ?? "latest");
  if (!TARGETS.includes(target)) throw Error("Expected --target win32-x64, linux-x64 or darwin-arm64.");
  await fs.access(path.join(ROOT, ".git"));
  const directory = workspacePath(".tmp/codex-compatibility", target), reportRoot = path.join(directory, "report");
  const passedFile = workspacePath(".cache/codex-compatibility", target, "passed.json");
  const baselineFile = workspacePath(".cache/codex-compatibility", target, "last-stable.json");
  await fs.mkdir(reportRoot, { recursive: true });
  let release, input, baseline;
  let step = "resolve";
  async function readBaseline() {
    if (requested !== "latest") return undefined;
    try { return JSON.parse(await fs.readFile(baselineFile, "utf8")); }
    catch (error) { if (error.code !== "ENOENT" && !(error instanceof SyntaxError)) throw error; }
  }
  try {
    baseline = await readBaseline();
    if (phase === "resolve" || phase === "run") {
      for (const entry of await fs.readdir(reportRoot, { withFileTypes: true })) if (entry.isFile()) await fs.unlink(path.join(reportRoot, entry.name));
      release = { ...await resolveRelease(target, requested), requested };
      await fs.writeFile(path.join(directory, "release.json"), JSON.stringify(release, null, 2));
      console.log(`Resolved Codex ${release.version} (${target})`);
    } else {
      release = JSON.parse(await fs.readFile(path.join(directory, "release.json"), "utf8"));
      requested = release.requested ?? requested;
      baseline = await readBaseline();
    }
    if (release.target !== target) throw Error("Resolved package target does not match this job.");
    if (phase === "resolve") return true;
    const archive = path.join(directory, "package.vsix");
    if (phase === "download" || phase === "run") {
      step = "download";
      // A manually repeated all-in-one run may have an old package at this path.
      if (phase === "run") await fs.rm(archive, { force: true });
      await download(release, archive);
      input = { target, version: release.version, vsixSha256: await fileHash(archive), checkerSha256: await checkerHash() };
      await fs.writeFile(path.join(directory, "input.json"), JSON.stringify(input, null, 2));
      console.log(`VSIX SHA-256: ${input.vsixSha256}`);
    } else {
      step = "verify-input";
      input = JSON.parse(await fs.readFile(path.join(directory, "input.json"), "utf8"));
      if (input.vsixSha256 !== await fileHash(archive) || input.checkerSha256 !== await checkerHash() || input.version !== release.version || input.target !== target) throw Error("Cached input fingerprint does not match this run.");
    }
    if (phase === "download") return true;
    const force = args.includes("--force") || process.env.CODEX_COMPAT_FORCE === "true";
    let previous;
    try { previous = JSON.parse(await fs.readFile(passedFile, "utf8")); } catch (error) { if (error.code !== "ENOENT" && !(error instanceof SyntaxError)) throw error; }
    if (!force && reusable(previous, input)) {
      await saveReport(reportRoot, { ...previous, reused: true }, baseline ?? previous);
      if (requested === "latest" && !baseline) await fs.writeFile(baselineFile, JSON.stringify(previous, null, 2));
      console.log("Reused successful compatibility result.");
      return true;
    }
    step = "extract";
    const extraction = await fs.mkdtemp(path.join(directory, "inspection-"));
    const extensionRoot = await extractVsix(archive, extraction);
    step = "validate-package";
    const metadata = await validatePackage(extensionRoot, release);
    step = "feature-check";
    const result = await checkExtension(extensionRoot, metadata, path.join(extraction, "customizer-storage"));
    const compatible = result.checks.length > 0 && result.checks.every(check => check.ok);
    const report = { ...input, state: compatible ? "compatible" : "incompatible", checkedAt: new Date().toISOString(), layout: result.layout, checks: result.checks };
    step = "save-report";
    await saveReport(reportRoot, report, baseline);
    await fs.writeFile(path.join(reportRoot, "customizer.log"), result.messages.join("\n"));
    if (compatible) {
      await fs.mkdir(path.dirname(passedFile), { recursive: true });
      await fs.writeFile(passedFile, JSON.stringify(report, null, 2));
      if (requested === "latest") await fs.writeFile(baselineFile, JSON.stringify(report, null, 2));
    }
    else {
      try { await diagnostics(extensionRoot, reportRoot); }
      catch (error) { await fs.writeFile(path.join(reportRoot, "diagnostics-error.txt"), error.message); }
    }
    console.log(`${report.state}: Codex ${metadata.version} (${target}); ${result.checks.filter(check => check.ok).length}/${result.checks.length} checks passed.`);
    return compatible;
  } catch (error) {
    await saveReport(reportRoot, { target, version: release?.version, ...input, state: "infrastructure-error", phase: step, error: error.message, checkedAt: new Date().toISOString() }, baseline);
    console.error(error.message);
    return false;
  }
}

module.exports = { selectRelease, selectedEntry, extractVsix, validatePackage, checkExtension, reusable, compareReport, summary, main };
if (require.main === module) main().then(ok => { if (!ok) process.exitCode = 1; }).catch(error => { console.error(error.message); process.exitCode = 1; });
