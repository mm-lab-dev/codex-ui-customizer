"use strict";

// One subscription per webview, shared by history rows and the chat header.
function createPinRefresh({ read, decode, window, document, intervalMs = 3000 }) {
  const listeners = new Set();
  let snapshot = {}, fingerprint, timer, pending, generation = 0;

  function refresh({ afterPending = false } = {}) {
    if (pending) return afterPending ? pending.catch(() => {}).then(() => refresh()) : pending;
    const currentGeneration = generation;
    pending = Promise.resolve().then(read).then(value => {
      const next = decode(value);
      const key = JSON.stringify(next);
      if (currentGeneration === generation && key !== fingerprint) {
        fingerprint = key;
        snapshot = next;
        for (const listener of listeners) listener();
      }
      return value;
    }).finally(() => { pending = undefined; });
    return pending;
  }

  function refreshIfVisible() {
    if (document.visibilityState !== "hidden") {
      // Retain the last successful value if a background read fails.
      void refresh().catch(() => {});
    }
  }

  function subscribe(listener) {
    listeners.add(listener);
    if (listeners.size === 1) {
      window.addEventListener("focus", refreshIfVisible);
      document.addEventListener("visibilitychange", refreshIfVisible);
      timer = window.setInterval(refreshIfVisible, intervalMs);
      if (pending && document.visibilityState !== "hidden") {
        void refresh({ afterPending: true }).catch(() => {});
      } else {
        refreshIfVisible();
      }
    }
    return () => {
      listeners.delete(listener);
      if (listeners.size) return;
      generation++;
      window.removeEventListener("focus", refreshIfVisible);
      document.removeEventListener("visibilitychange", refreshIfVisible);
      window.clearInterval(timer);
    };
  }

  return { subscribe, getSnapshot: () => snapshot, refresh };
}

module.exports = { createPinRefresh };
