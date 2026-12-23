# Change Log

## 0.7.6

- Restore folder names in `all` on Rspack builds, including Windows Codex 26.1218.51550. The home preview and history popup now show each folder to the left of the pin button. Hover over the name to see its path.
- Mark the next startup chat with a blue vertical bar in place of the triangle. The bold title and hover description remain.
- Run Apply and reload the VS Code window to refresh existing history customizations.

## 0.7.5

- Support Windows Codex 26.1218.51550 with the existing generation 5 profile for 26.1215.
- Follow references from the exported history header and project selector. Unrelated first uses, back-button artwork and extra workspace exports no longer shift dependency matching.
- Resolve native dependencies from verified originals when reopening an already customized WebView.

## 0.7.4

- Support Windows Codex 26.1215.22330 in generation 5, including its generated search ID and revised native history components.
- Discover history through behavior anchors and locate the header through its reviewed public export, avoiding removed UI IDs and arguments.
- Normalize namespace declaration order as well as module IDs and reviewed exports, while retaining semantic and dependency validation.
- Share failed discovery across feature fallback checks within one request; retry discovery on the next request.

## 0.7.3

- Number adapters consecutively by version range as `generation-1` through `generation-5`. Each range has its own adapter ID even when implementation helpers are shared.
- Report numbered IDs in status and new backups, retain old-backup restoration, and keep unregistered newer versions on the latest number.

## 0.7.2

- Route unregistered newer Codex releases to the latest adapter generation, including when its registered version range has an upper bound. Keep structural validation and reject unsupported historical gaps or invalid versions.

## 0.7.1

- Select the history adapter from explicit Codex version ranges, then validate only the selected adapter's structure. Structural mismatches never fall back to another generation.
- Keep structural changes as the reason for adding generation boundaries. Centralize inclusive lower and exclusive upper bounds, reject invalid/overlapping registrations, and retain version-independent verified-backup restoration.

## 0.7.0

- Select separate history adapters by structural generation, independently of Codex version numbers, and report the selected adapter in status.
- Resolve Rspack module IDs and reviewed public exports from normalized factory structures and import edges, including renamed modules and moved or merged chunks.
- Keep build variants in generation-local metadata, reject unknown/ambiguous contracts and conflicting dependencies, and preserve verified-backup restoration after native dependencies change.

## 0.6.23

- Support folder filtering, pins, and startup chat on Windows Codex 26.1212.32238 after its internal module IDs, exports, and atom-hook chunk changed.
- Verify the new build with a separate reviewed profile while preserving the 26.1201/26.1204 adapters and rejecting mixed dependencies.

## 0.6.22

- Add `startupChat.highlightEnabled` (default `true`) to hide the bold title and triangle independently of automatic startup navigation.

## 0.6.21

- Reduce the startup candidate triangle from 12px to 10px while preserving the bold title.

## 0.6.20

- Mark the next startup-chat candidate with a triangle and bold title in the home list and history popup on Codex 26.1201 and Windows 26.1204.
- Update the marker as workspace activity changes, including when folder filtering and pins are disabled. Startup navigation uses the same unfiltered candidate list.

## 0.6.19

- Support folder filtering, pins, and startup chat on Codex 26.1204.51411, including its atom-backed conversation metadata and updated UI imports.
- Preserve the reviewed Codex 26.1201 adapter and reject unrecognized or mixed dependency structures.

## 0.6.18

- Apply each feature independently and fix startup chat support for Codex 26.1120.50957 and 26.1123.91003.

## 0.6.17

- Restore the original all/cwd controls, pin icons, and header layout on Codex 26.1201.41126.

## 0.6.16

- Add folder filtering and pin controls to the Codex 26.1201.41126 home list.

## 0.6.15

- Keep history popup controls visible while workspace data is unavailable on Codex 26.1201.41126.

## 0.6.14

- Add support for Codex 26.1201.41126, with experimental filtering and pins in the history popup.

## 0.6.13

- Add experimental history filtering and pins, plus optional startup chat, on Windows Codex 26.1007.21434, 26.1021.22027, and 26.1106.51428. Pins work in the Recent, Local, and Cloud views.

## 0.6.12

- Add history popup filtering and pins alongside startup chat on Windows Codex 26.1117.31558 and 26.1117.41037.

## 0.6.11

- Support startup chat on the two Windows 26.1117 builds with filtering off. Restore verified backups even when new patches are unsupported.

## 0.6.10

- Improve compatibility with renamed JavaScript bindings and reject ambiguous matches.

## 0.6.9

- Fix the error screen when applying header controls to Codex 26.1123.92249.

## 0.6.8

- Match known Codex header and pin structures across builds with renamed bindings.

## 0.6.7

- Add support for Codex 26.1123.92249.

## 0.6.6

- Add optional startup chat, support Codex 26.1123.91003, and improve compatibility messages.

## 0.6.5

- Add **Unpin all chats** with confirmation.

## 0.6.4

- Fix a race during lock recovery and correct repository links.

## 0.6.3

- Rename the extension to Codex Customizer (Unofficial). Keep existing settings and patches compatible.

## 0.6.2

- Refresh pins when a Codex window regains focus and while it is visible.

## 0.6.1

- Show Apply and Remove progress and add legacy lock recovery.

## 0.6.0

- Restore folder filtering and pins for Codex 26.1120.50957.

## 0.5.0

- Add folder filtering, folder labels, and persistent pins.

## 0.4.0

- Add plain-text paste with **Ctrl+Shift+V**.

## 0.3.0

- Add optional VS Code file links and shared Apply, Remove, and status commands.

## 0.2.2

- Support stylesheets with hash-only filenames.

## 0.2.1

- Update packaging dependencies.

## 0.2.0

- Add configurable message styles and Remote-SSH support.

## 0.1.1

- Add CSS backup and restoration.

## 0.1.0

- Initial message-styling prototype.
