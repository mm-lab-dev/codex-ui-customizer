"use strict";

// Serialized into the reviewed IDE header. Only native conversation metadata is
// used; no messages are read or sent. Each WebView gets one startup attempt.
function createStartupChat(document, window, idField = "conversationId") {
  const normalize = value => {
    if (typeof value !== "string" || !value.trim()) return null;
    let path = value.replace(/\\/g, "/");
    const windows = /^[a-z]:\//i.test(path) || path.startsWith("//");
    if (!windows && !path.startsWith("/")) return null;
    path = path.replace(/\/+$/, "") || "/";
    return windows ? path.toLowerCase() : path;
  };
  function latest(items, projects) {
    const roots = Object.values(projects ?? {}).flatMap(project => project?.rootPaths ?? []).map(normalize).filter(Boolean);
    let selected = null, newest = -Infinity;
    for (const item of items ?? []) {
      const row = item.conversation, cwd = normalize(row?.cwd);
      if (item.kind !== "local" || !row?.[idField] || row.hostId !== "local" || !cwd ||
          !roots.some(root => cwd === root || cwd.startsWith(root === "/" ? root : root + "/"))) continue;
      const recent = row.recencyAt ?? row.updatedAt;
      const at = Number.isFinite(recent) ? recent : Number.isFinite(row.createdAt) ? row.createdAt : 0;
      if (at > newest) { selected = row; newest = at; }
    }
    return selected;
  }
  let done = Boolean(document.querySelector('meta[name="initial-route"]')?.content);
  let context, pending, deadline;
  const interactions = ["pointerdown", "keydown", "beforeinput", "input", "paste", "drop", "compositionstart"];
  function stop() {
    done = true;
    window.clearTimeout(pending);
    window.clearTimeout(deadline);
    for (const type of interactions) document.removeEventListener(type, interact, true);
    document.removeEventListener("visibilitychange", visibility);
    window.removeEventListener("pagehide", stop);
  }
  function interact(event) { if (event.isTrusted !== false) stop(); }
  function visibility() { if (context) update(context); }
  function update(next) {
    context = next;
    window.clearTimeout(pending);
    if (done) return;
    const { location, query, projects } = context;
    // Preserve restored chats, deep links and explicit new-chat/panel routes.
    if (location.pathname !== "/" || location.search || query.isError) { stop(); return; }
    if (!query.isSuccess || query.isFetching || document.visibilityState !== "visible") return;
    const roots = Object.values(projects ?? {}).flatMap(project => project?.rootPaths ?? []).map(normalize).filter(Boolean);
    if (!roots.length) return;
    // Give pending native route restoration and real user input precedence.
    pending = window.setTimeout(() => {
      if (done || document.visibilityState !== "visible") return;
      if (context.location.pathname !== "/" || context.location.search || context.query.isError) { stop(); return; }
      if (!context.query.isSuccess || context.query.isFetching) return;
      const draft = document.querySelector('[data-composer-input] .ProseMirror');
      if (draft?.textContent?.trim()) { stop(); return; }
      const row = latest(context.items, context.projects);
      stop();
      if (row) {
        try { context.navigate("/local/" + encodeURIComponent(row[idField]), { replace: true }); }
        catch { window.console?.warn("Codex Customizer: could not open the startup chat."); }
      }
    }, 250);
  }
  if (!done) {
    for (const type of interactions) document.addEventListener(type, interact, true);
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("pagehide", stop);
    deadline = window.setTimeout(stop, 30000);
  }
  return { latest, update, stop };
}

module.exports = { createStartupChat };
