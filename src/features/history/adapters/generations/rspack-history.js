"use strict";

const { verifyRspackHistoryModules, transformRspackHistory } = require("../rspack-history");
const { factories, parse } = require("../../../../webview/rspack-modules");

function probe({ target, source }) {
  if (!target.rspack) return null;
  const contracts = factories(parse(source)).filter(property => {
    const functions = property.value.body.body.filter(node => node.type === "FunctionDeclaration");
    return [
      ["desktopDeepLinkConversationId"], ["localConversations", "useMemo"],
      ["autoFocusSearch", "useDeferredValue"], ["mergedTasks", "header.recentTasks.seeAll"],
    ].every(anchors => functions.some(node => anchors.every(anchor => source.slice(node.start, node.end).includes(anchor))));
  });
  return contracts.length === 1 ? { loader: "rspack", rows: "merged-local-conversations" } : null;
}

module.exports = {
  id: "rspack-history-v1",
  probe,
  async snapshot({ target, options }) {
    const { directoryFilter, pins, startupChat, startupHighlight } = options;
    const resolution = await verifyRspackHistoryModules(target, options);
    const revision = `29-rspack-history-${directoryFilter}-${pins}-${startupChat}-${Boolean(startupChat && startupHighlight)}`;
    const transform = source => transformRspackHistory(source, { history: directoryFilter || pins, directoryFilter, pins,
      startup: startupChat, startupHighlight, resolution });
    const files = await Promise.all(target.targets.map(file => this.snapshotFile(file, transform, true, revision)));
    return { ...target, files, revision, variant: resolution.profile.id, historyPopup: directoryFilter || pins,
      patched: files.some(file => file.patched), outdated: files.some(file => file.outdated || !file.patched) && files.some(file => file.patched) };
  },
};
