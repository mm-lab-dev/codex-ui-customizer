"use strict";
const acorn = require("acorn");
const { createHash } = require("node:crypto");
const { transformHeader } = require("../directory-filter-header");
const { discoverHeader, discoverCatalog, discoverNavigation, reviewedCatalog } = require("../directory-filter-structure");
const { discoverHistoricalHeader } = require("../startup-chat-structure");
const { startupSnapshot } = require("./esm-startup");
const digest = value => createHash("sha256").update(value).digest("hex");

function catalogAdapter(main, { directoryFilter = true, pins = true } = {}) {
  const refreshed = main.includes("db=q(Q,({get:e})=>Jy(e,$o.LOCAL_PROJECTS)??{})");
  const latest = main.includes("rb=J(Q,({get:e})=>By(e,yd.LOCAL_PROJECTS)??{})");
  const modern = main.includes("Vy=K(Q,({get:e})=>Ey(e,rm.LOCAL_PROJECTS)??{})");
  let catalogAdapter = reviewedCatalog(refreshed ? "26.1123.92249" : latest ? "26.1123" : modern ? "26.1120" : "legacy");
  try {
    if (directoryFilter && (refreshed ? !main.includes("db as tOn") : latest ? !main.includes("rb as YDn") : modern ? !main.includes("Vy as JEn") : !main.includes("Dy=U(Q,({get:e})=>oy(e,is.LOCAL_PROJECTS)??{})") || !main.includes("Dy as _yn"))) throw Error("Unsupported IDE workspace catalog export.");
    if (pins && !(refreshed ? ["W$ as jJ", "gD as iln", "_D as rln", "vD as eln"] : latest ? ["U$ as jJ", "oD as eln", "sD as $cn", "cD as Xcn"] : modern ? ["G$ as FJ", "YE as ncn", "XE as tcn", "ZE as Qsn"] : ["nH as LCt", "OE as ben", "rH as ICt", "AE as gen"]).every(fragment => main.includes(fragment))) throw Error("Unsupported IDE native pin exports.");
    // Use the value-selecting query (xbt), not the raw {value} query (Dy).
    if (pins && !(refreshed ? ["s_ as vFn", "Nbt as zOn", "Ebt as UOn", "V_ as mPn"] : latest ? ["Yg as fFn", "Vbt as NOn", "Pbt as LOn", "j_ as cPn"] : modern ? ["zg as fPn", "xbt as MDn", "mbt as IDn", "y_ as cNn"] : ["kg as FTn", "ly as nbn", "Fmt as obn", "a_ as Pwn"]).every(fragment => main.includes(fragment))) throw Error("Unsupported IDE persistent pin exports.");
  } catch (error) {
    try { catalogAdapter = discoverCatalog(main, { directoryFilter, pins }); }
    catch { throw error; }
  }
  if (catalogAdapter && !catalogAdapter.structural) {
    const graph = discoverCatalog(main, { directoryFilter, pins });
    catalogAdapter = { ...graph, id: catalogAdapter.id, structural: false };
  }
  return catalogAdapter;
}

async function snapshot({ target, source, options, validate = true }) {
 const { directoryFilter = true, pins = directoryFilter, startupChat = false } = options;
  if (validate && startupChat && !directoryFilter && !pins) return startupSnapshot.call(this, target, { source });
  if (validate && (directoryFilter || pins)) {
    target.catalogAdapter = catalogAdapter(await this.readStartupModule(target, target.catalogPath), { directoryFilter: directoryFilter || startupChat, pins });
  }
  let navigationExport;
  if (validate && startupChat) {
    // Validate the extra native router export before emitting its import.
    source ??= await this.readOriginal(target);
    const ast = acorn.parse(source, { ecmaVersion: "latest", sourceType: "module" });
    const refreshed = source.includes("t1t as Ae");
    const latest = refreshed || source.includes("e1t as De");
    let react = ast.body.find(node => node.type === "ImportDeclaration" && node.specifiers.some(spec => spec.imported?.name === (refreshed ? "_rt" : latest ? "grt" : "Ant") && spec.local.name === (refreshed ? "We" : latest ? "Xe" : "r")));
    if (!react) react = discoverHeader(source, target.catalogAdapter).react;
    if (!react) throw Error("Unsupported IDE startup-chat router import.");
    const router = await this.readStartupModule(target, react.source.value);
    navigationExport = discoverNavigation(router);
  }
  target.revision = `25-header-${directoryFilter}-${pins}-${startupChat}`;
  if (target.catalogAdapter) target.revision += `-${digest(JSON.stringify([target.catalogAdapter.exports, navigationExport])).slice(0, 16)}`;
  return this.snapshotFile(target, source => transformHeader(source, { directoryFilter, pins, startupChat, catalogAdapter: target.catalogAdapter, navigationExport }), validate, target.revision);

}

module.exports = { id: "esm-native-header-v1", catalogAdapter,
 probe: ({ target, source }) => {
   if (target.rspack || source.includes("cloudtasksQuery") || discoverHistoricalHeader(source, target.catalogPath)) return null;
   try { return discoverHeader(source); }
   catch (error) {
     // The first native-header variant predates the structural profiles.
     // Its frozen transformer still verifies the exact reviewed boundaries.
     if (!/Unsupported/.test(error.message)) throw error;
     transformHeader(source);
     return { contract: "reviewed-native-header" };
   }
 },
 snapshot };
