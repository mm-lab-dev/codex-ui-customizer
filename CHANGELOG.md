# Change Log

## 0.6.6

- Support folder filtering, pins, and optional startup chat opening with Codex 26.1123.91003. Keep support for previously supported builds.
- Add optional startup chat opening, disabled by default. Enable `startupChat.enabled` to open the most recently active chat in the current workspace, regardless of all/cwd or pins. This feature supports Codex 26.1120.50957 and 26.1123.91003.
- Keep the new-chat screen when no matching chat is loaded. Preserve restored chats, explicitly opened panels, drafts, and user input; later history updates do not switch the chat.
- Allow startup chat opening to be used independently of folder filtering. Apply and Remove manage both features.
- Show the installed Codex version and update/reapply guidance when a feature cannot be applied because its internal structure is unsupported. Check updates to both Codex Customizer and Codex; if both are current, report a compatibility issue. Keep separate messages for missing files, backup problems, and conflicting edits.
- Update a packaging dependency to address reported vulnerabilities.

## 0.6.5

- Add a **… → Unpin all chats** action to the left of all/cwd in the home header and conversation history. Use a borderless ellipsis icon and a borderless menu row with hover/focus feedback.
- Confirm before clearing all saved pins, including chats outside the current filter or search; retain conversations. Disable the action when empty and support retry after failed saves.
- Advance the managed header patch to revision 14 so Apply upgrades existing installations.

## 0.6.4

- Fix a race during stale-lock recovery so two VS Code windows cannot replace each other's newly acquired locks during Apply or Remove.
- Restore GitHub repository and issue links to `mm-lab-dev/codex-ui-customizer`.

## 0.6.3

- Preserve the existing plain-text paste patch bytes during the rename so upgrades recognize and restore previously installed patches.
- Rename the extension to Codex Customizer (Unofficial) and align command, settings, notification, and Output channel labels.
- Clarify that this extension customizes OpenAI's official Codex extension for VS Code; retain the existing extension ID and setting keys.

## 0.6.2

- Refresh saved pins when returning to a Codex window and periodically while its view is visible.

## 0.6.1

- Show Apply/Remove progress and elapsed lock-wait time; use status-bar progress for automatic checks.
- Use renewable leases for customization and file-link locks; keep status available during contention and provide confirmed recovery for local legacy locks.
- Document when legacy-lock recovery is needed and how to use it.

## 0.6.0

- Restore conversation filtering and pins after updating Codex to 26.1120.50957; retain support for 26.1111.21308.
- Fix pin-state reads so pin/unpin works in both history and the open-chat header.

## 0.5.0

- Add all/cwd conversation filtering, inline folder labels, and persistent pins in history and the open-chat header; enabled by default.
- Keep pin controls compact, with hover/focus outlines and visible pinned states.
- Retain message styling, Ctrl+Shift+V plain-text paste, optional VS Code file opening, and shared Apply/Remove/status management.
- Refresh the README with illustrated feature previews.

## 0.4.0

- Add plain-text paste with Ctrl+Shift+V and verified restoration.

## 0.3.0

- Add configurable file-link handling and unified Apply/Remove/status, with shared locking and persistent suspension.

## 0.2.2

- Support hash-only CSS filenames and stricter stylesheet discovery.

## 0.2.1

- Update packaging dependencies.

## 0.2.0

- Introduce Codex UI Customizer, configurable message styles, and Remote-SSH support.

## 0.1.1

- Add CSS backup and restoration.

## 0.1.0

- Initial message-styling prototype.
