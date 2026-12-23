"use strict";

function visit(node, callback, parent, field) {
  if (!node || typeof node !== "object") return;
  if (node.type) callback(node, parent, field);
  for (const [key, value] of Object.entries(node)) {
    if (Array.isArray(value)) value.forEach(child => visit(child, callback, node, key));
    else if (value?.type) visit(value, callback, node, key);
  }
}

module.exports = { visit };
