"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const { pipeline } = require("node:stream/promises");
const { createWriteStream } = require("node:fs");
const yazl = require("yazl");
const { selectRelease, selectedEntry, extractVsix, validatePackage, checkExtension, reusable, summary } = require("../scripts/check-codex-compatibility.cjs");

const asset = "Microsoft.VisualStudio.Services.VSIXPackage";
function release(version, targetPlatform, preRelease = false) {
  return { version, targetPlatform, properties: [{ key: "Microsoft.VisualStudio.Code.PreRelease", value: String(preRelease) }], files: [{ assetType: asset, source: `https://openai.gallerycdn.vsassets.io/${version}/${targetPlatform}/package.vsix` }] };
}
const gallery = versions => ({ results: [{ extensions: [{ publisher: { publisherName: "openai" }, extensionName: "chatgpt", versions }] }] });

test("upstream resolver selects the latest stable target, independent of list order", () => {
  const data = gallery([release("26.51123.91003", "linux-x64", true), release("26.1120.50957", "linux-x64"),
    release("26.1123.91003", "win32-x64"), release("26.1123.91003", "linux-x64")]);
  assert.equal(selectRelease(data, "linux-x64").version, "26.1123.91003");
  assert.equal(selectRelease(data, "linux-x64", "26.51123.91003").version, "26.51123.91003");
  assert.equal(selectRelease(gallery([release("26.1123.91003", "universal")]), "darwin-arm64").packageTarget, "universal");
  assert.throws(() => selectRelease(data, "darwin-arm64"), /no darwin-arm64 VSIX yet/);
  assert.throws(() => selectRelease(data, "linux-x64", "26.9999.1"), /No matching/);
  assert.throws(() => selectRelease(data, "../outside"), /Unsupported target/);
  assert.throws(() => selectRelease(data, "linux-x64", "latest\nvalue"), /Expected latest/);
  const untrusted = gallery([release("26.1123.91003", "linux-x64")]);
  untrusted.results[0].extensions[0].versions[0].files[0].source = "https://example.invalid/package.vsix";
  assert.throws(() => selectRelease(untrusted, "linux-x64"), /Unexpected Marketplace/);
  untrusted.results[0].extensions[0].publisher.publisherName = "someone-else";
  assert.throws(() => selectRelease(untrusted, "linux-x64"), /Official openai.chatgpt/);
});

test("successful-result reuse requires the same version, target, VSIX and checker", () => {
  const input = { target: "linux-x64", version: "26.1123.91003", vsixSha256: "one", checkerSha256: "two" };
  const previous = { ...input, state: "compatible" };
  assert.equal(reusable(previous, input), true);
  for (const key of Object.keys(input)) assert.equal(reusable(previous, { ...input, [key]: "changed" }), false, key);
  assert.equal(reusable({ ...previous, state: "incompatible" }, input), false);
  assert.equal(reusable(null, input), false);
});

async function temporary(t) {
  const root = await fs.mkdtemp(path.join(__dirname, ".tmp-upstream-"));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  return root;
}

async function zip(file, entries) {
  const archive = new yazl.ZipFile();
  for (const [name, value, options] of entries) archive.addBuffer(Buffer.from(value), name, options);
  archive.end();
  await pipeline(archive.outputStream, createWriteStream(file));
}

test("VSIX extraction keeps inspection data and excludes native executables", async t => {
  const root = await temporary(t), file = path.join(root, "input.vsix");
  await zip(file, [["extension/package.json", "{}"], ["extension/out/extension.js", "const source=true;"],
    ["extension/dist/alternate.cjs", "module.exports={};"], ["extension/webview/assets/main.css", "body{}"],
    ["extension/bin/codex", "not executed"], ["extension/node_modules/dependency/index.js", "not needed"]]);
  const output = await extractVsix(file, path.join(root, "extracted"));
  assert.equal(await fs.readFile(path.join(output, "dist/alternate.cjs"), "utf8"), "module.exports={};");
  await assert.rejects(fs.access(path.join(output, "bin/codex")), { code: "ENOENT" });
  await assert.rejects(fs.access(path.join(output, "node_modules")), { code: "ENOENT" });
  assert.equal(selectedEntry("extension/webview/alternate/style.css"), true);
});

test("duplicate, symlink and traversal VSIX entries are rejected", async t => {
  const root = await temporary(t);
  const duplicate = path.join(root, "duplicate.vsix");
  await zip(duplicate, [["extension/package.json", "{}"], ["extension/package.json", "{}"]]);
  await assert.rejects(extractVsix(duplicate, path.join(root, "duplicate")), /Duplicate/);
  const symlink = path.join(root, "symlink.vsix");
  await zip(symlink, [["extension/out/extension.js", "/outside", { mode: 0o120777 }]]);
  await assert.rejects(extractVsix(symlink, path.join(root, "symlink")), /symlinks/);
  const traversal = path.join(root, "traversal.vsix");
  await zip(traversal, [["extension/aa/bb/escaped.js", "outside"]]);
  const bytes = await fs.readFile(traversal);
  const original = Buffer.from("extension/aa/bb/escaped.js"), unsafe = Buffer.from("extension/../../escaped.js");
  assert.equal(original.length, unsafe.length);
  for (let index = bytes.indexOf(original); index >= 0; index = bytes.indexOf(original, index + unsafe.length)) unsafe.copy(bytes, index);
  await fs.writeFile(traversal, bytes);
  await assert.rejects(extractVsix(traversal, path.join(root, "traversal")), /invalid relative path|Unsafe/);
  await assert.rejects(fs.access(path.join(root, "escaped.js")), { code: "ENOENT" });
});

async function fixture(t) {
  const root = await temporary(t), extensionRoot = path.join(root, "extension"), assets = path.join(extensionRoot, "webview/assets");
  await fs.mkdir(assets, { recursive: true });
  await fs.mkdir(path.join(extensionRoot, "out"));
  const metadata = { publisher: "openai", name: "chatgpt", version: "26.1123.91003", main: "./out/extension.js" };
  await fs.writeFile(path.join(extensionRoot, "package.json"), JSON.stringify(metadata));
  await fs.writeFile(path.join(root, "extension.vsixmanifest"), '<PackageManifest><Metadata><Identity Id="chatgpt" Version="26.1123.91003" Publisher="openai" TargetPlatform="linux-x64" /></Metadata></PackageManifest>');
  await fs.copyFile(path.join(__dirname, "fixtures/codex-file-target.txt"), path.join(extensionRoot, "out/extension.js"));
  await fs.copyFile(path.join(__dirname, "fixtures/codex-ide-header-26.1123.txt"), path.join(assets, "header-reviewed.js"));
  const catalog = await fs.readFile(path.join(__dirname, "fixtures/codex-ide-catalog-26.1123.txt"), "utf8");
  await fs.writeFile(path.join(assets, "app-initial-76cafbf16fdf.js"), catalog + "\nvar NativeRow;export{NativeRow as pR};\n");
  await fs.copyFile(path.join(__dirname, "fixtures/codex-ide-router-26.1123.txt"), path.join(assets, "app-initial-f3ea6b8585db.js"));
  await fs.writeFile(path.join(assets, "index.js"), 'const deps=["./app-initial-76cafbf16fdf.js"];');
  await fs.writeFile(path.join(assets, "main.css"), "body{}\n");
  await fs.writeFile(path.join(extensionRoot, "webview/index.html"), '<script type="module" src="./assets/index.js"></script><link rel="stylesheet" href="./assets/main.css">');
  return { root, extensionRoot, assets, metadata };
}

test("package identity and platform must match resolved Marketplace release", async t => {
  const f = await fixture(t), expected = { version: f.metadata.version, packageTarget: "linux-x64" };
  assert.deepEqual(await validatePackage(f.extensionRoot, expected), f.metadata);
  await assert.rejects(validatePackage(f.extensionRoot, { ...expected, version: "26.1.1" }), /identity\/version/);
  await assert.rejects(validatePackage(f.extensionRoot, { ...expected, packageTarget: "win32-x64" }), /target mismatch/);
});

test("compatibility checker exercises real Apply/Remove, generated imports and three feature modes", async t => {
  const f = await fixture(t);
  const result = await checkExtension(f.extensionRoot, f.metadata, path.join(f.root, "storage"));
  assert.equal(result.checks.length, 21);
  assert.deepEqual(result.checks.filter(check => !check.ok), []);
  assert.equal(result.checks.filter(check => check.feature === "restoration" && check.state === "exact").length, 3);
  assert.ok(result.messages.some(line => line.includes("Settings startupChat.enabled: true")));
});

test("unknown upstream structure fails while independent features run and restore", async t => {
  const f = await fixture(t), file = path.join(f.assets, "app-initial-76cafbf16fdf.js");
  const source = (await fs.readFile(file, "utf8")).replace("rb as YDn", "missingCatalog as Changed");
  await fs.writeFile(file, source);
  const result = await checkExtension(f.extensionRoot, f.metadata, path.join(f.root, "storage"));
  const failed = result.checks.filter(check => !check.ok);
  assert.equal(failed.length, 3);
  assert.ok(failed.every(check => check.feature.startsWith("header/") && check.state === "unsupported"));
  assert.ok(result.checks.filter(check => check.feature === "css").every(check => check.ok));
  assert.ok(result.checks.filter(check => check.feature === "restoration").every(check => check.ok));
  assert.equal(await fs.readFile(file, "utf8"), source);
});

test("summary distinguishes retrieval errors from unsupported structure and marks cached success", () => {
  const text = summary({ target: "linux-x64", state: "infrastructure-error", error: "Marketplace HTTP 503" });
  assert.match(text, /infrastructure-error/);
  assert.match(text, /HTTP 503/);
  const passed = summary({ target: "linux-x64", state: "compatible", reused: true, checkedAt: "earlier", vsixSha256: "hash" });
  assert.match(passed, /Reused successful check/);
  assert.match(passed, /do not validate live VS Code UI/);
});
