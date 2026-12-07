"use strict";

// Use the browser's current hit-testing and focus modality, rather than React
// hover/focus flags that can survive a row moving after pin/unpin.
const PIN_STYLE = `
[data-cuc-pin-control] {
  opacity: 0 !important;
  pointer-events: none !important;
}
[data-cuc-pin-row]:hover [data-cuc-pin-control],
[data-cuc-pin-row]:has(:focus-visible) [data-cuc-pin-control],
[data-cuc-pin-control][aria-pressed="true"],
[data-cuc-pin-control][data-cuc-pin-header="true"],
[data-cuc-pin-control][aria-busy="true"],
[data-cuc-pin-control][data-cuc-pin-error="true"] {
  opacity: 1 !important;
  pointer-events: auto !important;
}
[data-cuc-pin-control]:focus-visible,
[data-cuc-pin-header="true"]:focus-visible,
[data-cuc-pin-more]:focus-visible,
[data-cuc-pin-menu-item]:focus-visible {
  outline: 2px solid var(--vscode-focusBorder, #007fd4);
  outline-offset: -2px;
}
[data-cuc-pin-more]:hover,
[data-cuc-pin-more][aria-expanded="true"] {
  background: var(--vscode-toolbar-hoverBackground, #ffffff14) !important;
  color: var(--vscode-foreground, #ccc) !important;
}
[data-cuc-pin-menu-item]:enabled:hover,
[data-cuc-pin-menu-item]:focus-visible {
  background: var(--vscode-menu-selectionBackground, #094771) !important;
  color: var(--vscode-menu-selectionForeground, #fff) !important;
}`;

module.exports = { PIN_STYLE };
