# Release 0.6.6

Version **0.6.6** adds `startupChat.enabled` (default `false`). On the reviewed
26.1120.50957 and 26.1123.91003 layouts, it opens the most recently active chat in the current
workspace once after native history metadata loads. all/cwd and pin order do not
affect selection. Restored routes, explicit new panels, drafts and user input
take precedence. Empty history is preserved; unavailable startup data expires
after 30 seconds. This feature shares verified header backups with directory
filtering but can be enabled independently.

This release also improves unsupported-structure diagnostics across directory
filtering, file links, plain-text paste, and CSS discovery. Messages include the
installed Codex version and update/reapply guidance, while missing files, backup
problems, and conflicting edits retain their own diagnostics. Compatibility is
still checked against internal structure; Codex 26.1007.21434 support is unchanged.

Version **0.6.5** adds **… → Unpin all chats** to the left of all/cwd in the home
header and conversation history. Confirmation explains that all saved pins are
cleared regardless of the current scope or search; conversations are retained.
The ellipsis uses a borderless icon, placed before all/cwd in list controls; the menu
item uses a borderless row with hover/focus feedback. Empty actions are disabled
and failed writes can be retried. Apply upgrades the
managed header patch to revision 14.

Version **0.6.4** fixes a race in expired-lock recovery and restores GitHub
links to `mm-lab-dev/codex-ui-customizer`.

The lock path and lease format are preserved. The `operation.lock.reclaim`
guard serializes changes to the lock directory. A process that is interrupted
while holding the guard can leave it behind; acquisition reports the guard
path and refuses to remove it automatically. Older builds do not participate
in the guard protocol. Close windows running older builds before testing the
upgrade or concurrent Apply/Remove in multiple windows.

Version **0.6.3** renames the display name to **Codex Customizer (Unofficial)**
and clarifies the official VS Code extension being customized. Extension ID
`mm-lab.codex-ui-customizer`, command IDs, and setting keys are unchanged.

Version **0.6.2** refreshes saved pins when a Codex window regains focus or its
view becomes visible, and every three seconds while visible. The managed header
patch advances to revision 11.

Version **0.5.0** is released. Version **0.6.0** adds compatibility with Codex
26.1120.50957 while retaining 26.1111.21308 support. Managed patch revision 10
also repairs pin-state reads in existing revision 9 installs on Apply. Original
backups and previous-version recovery fixtures are retained for upgrades.

Version **0.6.1** adds progress UI and renewable leases using proper-lockfile 4.1.2.
New leases renew every 5 seconds and expire after 30 seconds without renewal.
Old file locks remain protected. Recover Legacy Locks requires explicit local,
non-shared-storage confirmation and an exited PID; it does not require users to
manually delete files. The previous PID-only automatic recovery was superseded.
Run the Windows/Linux/macOS CI matrix before publishing; local verification is
currently Windows only. Shared/synced filesystems are unsupported. Lease checks
are advisory, not kernel fencing against suspension at any instruction.

## Prepare

Use Node.js 22+. Keep caches and outputs under the repository:

```powershell
$env:npm_config_cache = Join-Path (Get-Location) '.cache/npm'
$env:TEMP = Join-Path (Get-Location) '.tmp'
$env:TMP = $env:TEMP
New-Item -ItemType Directory -Force .tmp, dist | Out-Null
npm ci
npm test
npm audit
npm run package -- --out dist/codex-customizer-0.6.6.vsix
```

Check package version, README image links, included assets, and exclusion of tests,
scripts, caches and previous VSIX files. Runtime dependencies are `acorn` and
`proper-lockfile` (with its transitive dependencies); the scoped
minimatch 11.0.10 override fixes build-tool advisories without shipping minimatch.

README previews can be regenerated with `scripts/render-readme-images.cjs`;
the script uses React 18.3.1 in `.tmp/directory-browser/node_modules` and Chromium.
The pictures use sample data and do not capture the user's conversations.

With the local cache/temp variables above set:

```powershell
npm install --prefix .tmp/directory-browser --no-audit --no-fund react@18.3.1 react-dom@18.3.1
node scripts/render-readme-images.cjs
```

## Final 0.6.6 compatibility update (2026-12-02)

- Version remains **0.6.6**. Added reviewed 26.1123.91003 workspace/pin/query/header/router bindings alongside the existing adapters. The open-chat pin reads the full thread state, and saved pins use the value-selecting query rather than its raw envelope.
- All 163 Windows tests passed. Dependency audit: zero vulnerabilities. Added 26.1123 native fixtures, independent feature-toggle/restore checks, and rejection of changed exports/headers.
- Chromium passed directory/pin/history checks on 26.1123 at 800 px and 500 px, plus regression checks on 26.1120. Startup checks passed in both directory-filter modes on 26.1123 with real React StrictMode.
- Read-only preflight against the installed Windows 26.1123.91003 checked every imported native binding in each enabled header variant. No installed extension files were changed by the agent.
- User-confirmed Remote-SSH check: operation worked after restarting the extension host. Before restart, the installed helper already contained the new message while the running process emitted the old message. Reinstalling the same version can leave old code active until the extension host restarts. The user did not report a separate checklist result for each feature.
- Unsupported messages now direct users to check both Codex Customizer and Codex updates, and report incompatibility when both are current.
- VSIX: `dist/codex-customizer-0.6.6.vsix` (75 entries). Verified version, default-off startup, all 18 runtime source files against local bytes, and development exclusions.
- SHA256: `C19766C9A547A16A82071623DA49F0E0EF2F7CB21E06342C506467CF5E28BA63`. Sidecar: `dist/codex-customizer-0.6.6.vsix.sha256`.
- Prior candidate retained as `dist/codex-customizer-0.6.6-before-26.1123.vsix`. Pending before publication: detailed per-feature restart/SSH smoke tests and hosted Windows/Linux/macOS CI. The agent did not install, publish, push, or tag during preparation.

## Earlier 0.6.6 preparation results (2026-12-02; superseded)

- Final release version: **0.6.6**, including startup chat and diagnostic improvements. README now focuses on user-facing features, settings, startup behavior, compatibility, and troubleshooting; implementation details remain in this preparation record.
- Clean dependency installation succeeded. All 157 tests passed on Windows; dependency audit reported zero vulnerabilities after updating the packaging-only minimatch override to 11.0.10.
- Chromium with real React StrictMode passed startup checks in both directory-filter modes, including cwd/activity selection, readiness, once-only navigation, and restored-route/draft/empty-history preservation.
- VSIX: `dist/codex-customizer-0.6.6.vsix` (75 entries). Verified package and VSIX manifest identity/version, default-off startup setting, all 18 runtime JavaScript files against source, merged changelog, README image assets, and development/build-dependency exclusions.
- SHA256: `103360067BAF31E2D9C9D4EA98425FDC55ECA76752910784B229B009F8F88587`. Sidecar: `dist/codex-customizer-0.6.6.vsix.sha256`.
- The prior diagnostics-only 0.6.6 VSIX is retained locally as `dist/codex-customizer-0.6.6-diagnostics-only.vsix`. It is not the release artifact.
- Pending before publication: installed-VSIX restart smoke test, Remote-SSH validation, and hosted Windows/Linux/macOS CI. No install, publish, push, or tag was performed during preparation.

## Startup-chat candidate verification (2026-12-02; superseded)

The development candidate below was labeled 0.6.7 during implementation. The
final release is 0.6.6 and includes both startup chat and diagnostic improvements.

- Windows: 157 tests passed, 0 failed, 0 skipped. Covered cwd/activity selection, readiness, cancellation, shared-header upgrades, idempotence, exact restoration, default-off configuration, and Apply/Remove suspension.
- Chromium with real React StrictMode: both directory-filter modes passed native-query readiness, once-only selection, route replacement, restored-route/draft/empty-history preservation, and no React errors. Reproduce with `node scripts/verify-startup-chat-browser.cjs <chromium-executable>`; React/ReactDOM dependencies use the existing `.tmp/directory-browser/node_modules` fixture environment.
- Read-only preflight against the installed Codex 26.1120.50957 generated both header variants using verified originals and the inspected router export. No installed Codex files were modified.
- VSIX: `dist/codex-customizer-0.6.7.vsix` (75 entries). Verified identity/version, default-off setting, all 18 runtime JavaScript files against source bytes, and development exclusions.
- SHA256: `95C418B2B9295FBA4EB7F2C29C4EB35408CE8B37191C1B715172725AEDA22C4E`. Sidecar: `dist/codex-customizer-0.6.7.vsix.sha256`.
- Pending: installed-VSIX restart smoke test, Remote-SSH validation, and hosted Windows/Linux/macOS CI. No install, publish, push, or tag was performed during preparation.

## Diagnostics-only candidate verification (2026-12-02; superseded)

This earlier 0.6.6 candidate did not yet contain startup chat. Its VSIX is
superseded by the final 0.6.6 package; use the final preparation results above.

- Windows: 148 tests passed, 0 failed, 0 skipped. Covered unsupported CSS paths, compatibility messages, and file-link status wording.
- VSIX: `dist/codex-customizer-0.6.6.vsix` (74 entries). Verified version, extension identity, all 17 runtime JavaScript files against source bytes, and exclusion of development artifacts.
- SHA256: `E870362BF73E3C1F0CACE6C94E74FEF59291BEC136569A55ABC386C79F7A22ED`. Sidecar: `dist/codex-customizer-0.6.6.vsix.sha256`.
- Pending: installed-VSIX smoke test, Remote-SSH validation, and hosted Windows/Linux/macOS CI. No install, publish, push, or tag was performed during preparation.

## 0.6.5 local preparation results (2026-12-01)

- Windows: 145 tests passed, 0 failed, 0 skipped. Dependency audit reported zero vulnerabilities.
- Both reviewed Codex IDE layouts passed browser checks for bulk-unpin confirmation, cancellation, empty state, rejected writes, retry, hidden/remote pins, and persistent-state updates. Checked the confirmation layout at 500 px width.
- VSIX: `dist/codex-customizer-0.6.5.vsix` (73 entries). Verified version, extension identity, packaged runtime source, changelog, and development-artifact exclusions.
- SHA256: `5EBD526AEE9744642B10F446ECF86A4DC2454A8B854135B56C5937C8B8BA09E8`. Sidecar: `dist/codex-customizer-0.6.5.vsix.sha256`.
- Pending before publishing: installed-VSIX smoke test and hosted Windows/Linux/macOS matrix on the release commit. No install, publish, push, or tag was performed during preparation.

## 0.6.4 local preparation results (2026-12-01)

- Windows / Node.js 22.23.4: 143 tests passed after a clean dependency install. Dependency audit reported zero vulnerabilities.
- Forced the stale observation ordering in two real processes. Removing the guarded recheck in a verification copy caused the regression test to detect replacement of the active lease.
- Verified VSIX metadata, 73 archive entries, packaged runtime source, GitHub and README image URLs, and exclusions.
- VSIX SHA256: 54B9261FC9328C3DFE9410CA7635B0887A9358DD0C6D485575E3D70F1C7ECB97
- Pending before publishing: installed VSIX smoke test and the hosted Windows/Linux/macOS matrix on the release commit.

## 0.6.3 local preparation results (2026-12-01)

- Windows / Node.js 22.23.4: clean dependency install succeeded.
- `npm test`: 141 passed, 0 failed, 0 skipped.
- `npm audit`: 0 vulnerabilities.
- VSIX: `dist/codex-customizer-0.6.3.vsix` (73 entries).
- Verified packaged display name, version, preserved extension identity, new GitHub links, README image URLs/assets, and exclusion of tests, scripts, caches, and build outputs.
- SHA256: `AB75136E30C89F93806DDB3B6190697DE2D28BC1DE2B355F27576F54EB8DD57A`.
- FIX-063-01: reproduced the legacy upgrade failure before the fix; verified legacy patch recognition, idempotent Apply, exact restore/reapply, and refusal of modified patches. Existing Codex 26.1120.50957 patch and backup were also recognized in a read-only check. The serialized v2 function intentionally retains its legacy console label.
- Pending before publication: installed-VSIX UI checks and Windows/Linux/macOS CI matrix. No install, publish, push, or tag was performed during preparation.

## CI-063-02 verification (2026-12-01)

- Windows CI raw log identified test 28 (fixed 80 ms wait expired before automatic file-link restoration completed) and test 133 (CRLF conversion changed the frozen plain-paste fixture bytes).
- Test 28 now waits for completion of the automatic progress operation after each event/restart, with a diagnostic timeout. Production scheduling and patch recognition are unchanged.
- `.gitattributes` fixes JavaScript sources and text fixtures to LF, including Windows checkouts with `core.autocrlf=true`.
- Local Windows checkout: 141 tests passed. Fresh index checkouts with `core.autocrlf=true` and `false`, each with a clean CI-style dependency install: 141 passed in each.
- Confirmed the true checkout converts README to CRLF while serialized JavaScript and the frozen legacy patch remain LF; the false checkout keeps README LF.
- Repackaged 0.6.3 for verification: all 73 archive entries have the same names and byte hashes as the prepared VSIX. No new release or version bump is needed for this CI-only correction.
- Hosted Windows/Linux/macOS CI still needs to run after pushing these changes.

## CI-063-03 verification (2026-12-01)

- The Windows Actions run passed tests 28 and 133 and failed test 31 at the first notification assertion (140 of 141 passed).
- Customization tests now wait for automatic operations to finish, for progress or prompts to appear, or for the notification promise to settle. The startup and update test uses a 150 ms scheduling delay to exercise a check beyond the previous 80 ms wait.
- The customization test file passed all 23 tests. Fresh Windows checkouts with `core.autocrlf=true` and `false` each passed all 141 tests after a clean CI-style dependency install.
- Windows Actions subsequently passed test 31. That run passed 138 tests and canceled 3 after the cross-process lock recovery test stopped. The recovery race is addressed in 0.6.4.

## Before publishing

- Review the separate **Codex compatibility** workflow against the latest
  official VSIX packages; see [.github/COMPATIBILITY.md](.github/COMPATIBILITY.md).
  A successful structural check does not replace the live UI checks below.
- Install the VSIX manually, run Apply, wait for completion, then reload. Verify
  all/cwd, pin persistence, the open-chat pin, paste, and optional file opening.
- In two windows using the same history, pin and unpin a chat in one window and
  verify the other window reflects the saved state.
- Check the Remote-SSH host if publishing Remote-SSH compatibility claims.
- Commit and push source/README images to the configured repository so the image
  URLs rewritten by vsce are accessible. Publisher is `mm-lab`.

Publishing is a separate action: upload the VSIX to the Marketplace, or authenticate
the publisher and run `npm run publish`. Preparation does not publish, push or tag.
