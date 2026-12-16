"use strict";

const fs = require("node:fs/promises");
const path = require("node:path");
const acorn = require("acorn");

function within(root, file) {
  const relative = path.relative(root, file);
  return relative !== "" && relative !== ".." && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
}

async function localFile(root, reference) {
  if (!/^\.\/assets\/(?:[\w-]+\/)*[\w.-]+\.js$/.test(reference)) throw Error("Unsupported WebView module path.");
  const file = await fs.realpath(path.resolve(root, reference));
  if (!within(root, file) || !(await fs.stat(file)).isFile()) throw Error("WebView module escapes its directory or is not a regular file.");
  return file;
}

function moduleReferences(html) {
  const tags = html.matchAll(/<!--[\s\S]*?-->|<(script|style)\b((?:[^"'<>]|"[^"]*"|'[^']*')*)>[\s\S]*?<\/\1\s*>|<base\b[^>]*>/gi);
  const references = [];
  for (const tag of tags) {
    if (/^<base\b/i.test(tag[0])) throw Error("Unsupported WebView: <base> overrides local module paths.");
    if (tag[1]?.toLowerCase() !== "script") continue;
    const attributes = [...tag[2].matchAll(/\s+([^\s=<>/"']+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>\x60]+)))?/g)];
    const values = name => attributes.filter(item => item[1].toLowerCase() === name).map(item => item[2] ?? item[3] ?? item[4] ?? "");
    const types = values("type"), sources = values("src");
    if (!types.some(type => type.trim().toLowerCase() === "module")) continue;
    if (types.length !== 1 || sources.length !== 1) throw Error("Unsupported WebView: ambiguous module script attributes.");
    references.push(sources[0]);
  }
  if (new Set(references).size !== references.length) throw Error("Unsupported WebView: duplicate module entry scripts.");
  return references;
}

const parse = source => acorn.parse(source, { ecmaVersion: "latest", sourceType: "module" });

function identifyRspack(entries) {
  const starts = entries.filter(({ source }) => source.includes("__webpack_require__") && source.includes("__rspack_esm_ids"));
  // The bootstrap references the peer chunks through its ESM imports. A
  // module containing a bundle-related string alone is not an entry point.
  if (starts.length !== 1) return null;
  const [bootstrap] = starts;
  const ast = parse(bootstrap.source);
  const exportsRuntime = ast.body.some(node => node.type === "ExportNamedDeclaration" &&
    node.specifiers.some(spec => spec.exported.name === "__webpack_require__"));
  const dependencies = new Set(ast.body.filter(node => node.type === "ImportDeclaration").map(node => node.source.value));
  const peers = entries.filter(entry => entry !== bootstrap);
  if (!exportsRuntime || !peers.length ||
    !peers.every(entry => dependencies.has("./" + path.posix.basename(entry.reference)) &&
      /\bexport\s+const\s+__rspack_esm_ids\s*=/.test(entry.source) &&
      /\bexport\s+const\s+__webpack_modules__\s*=/.test(entry.source))) return null;
  return { ...bootstrap, ast, loadsAsyncStyles: /\bminiCssF\b/.test(bootstrap.source) };
}

async function discoverWebview(extensionPath, { legacyOnly = false } = {}) {
  const root = await fs.realpath(path.join(extensionPath, "webview"));
  const htmlFile = await fs.realpath(path.join(root, "index.html"));
  if (!within(root, htmlFile) || !(await fs.stat(htmlFile)).isFile()) throw Error("WebView HTML escapes its directory or is not a regular file.");
  const html = await fs.readFile(htmlFile, "utf8");
  const references = moduleReferences(html);
  if (!references.length || legacyOnly && references.length !== 1) throw Error("Unsupported WebView: expected one module entry script.");
  const entries = await Promise.all(references.map(async reference => {
    try {
      const file = await localFile(root, reference);
      return { reference, file, source: await fs.readFile(file, "utf8") };
    } catch (error) {
      if (references.length > 1 && error.code === "ENOENT") throw Error("Unsupported WebView: one of the module dependencies is missing.", { cause: error });
      throw error;
    }
  }));
  if (entries.length === 1) return { kind: "single-entry", root, htmlFile, html, entry: entries[0], entryCount: entries.length };
  const bootstrap = identifyRspack(entries);
  if (!bootstrap) throw Error("Unsupported WebView: could not identify a unique Rspack bootstrap.");
  return { kind: "rspack", root, htmlFile, html, entry: bootstrap, entries, entryCount: entries.length };
}

module.exports = { discoverWebview, localFile };
