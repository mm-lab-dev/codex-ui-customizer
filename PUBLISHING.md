# Release 0.7.6

Restores folder labels in the Rspack history row and replaces the startup
triangle with a blue bar. Revision 31 refreshes previously applied history
customizations on Apply. Reload the VS Code window after Apply completes.

The release files are `dist/codex-customizer-0.7.6.vsix` and
`dist/codex-customizer-0.7.6.vsix.sha256`. See VALIDATION.md for coverage
and the pre-publication checklist below for live UI checks.

## Release 0.7.5

Windows Codex 26.1218.51550 uses the existing generation 5 profile for 26.1215.
The VSIX and SHA-256 sidecar are in `dist/` under `codex-customizer-0.7.5.vsix`
and `codex-customizer-0.7.5.vsix.sha256`. See VALIDATION.md for coverage.

## Release 0.7.4

Supports Windows Codex 26.1215.22330 within generation 5. History discovery no
longer requires the fixed search ID or removed header argument; it validates the
reviewed public header export and native dependency graph. Namespace declaration
order is normalized alongside module IDs and reviewed exports. Failed discovery
is shared within an operation and retried on subsequent requests.

All 261 tests and 63 isolated official-package checks passed. Chrome verified
12 pages, including the native generated search ID, portal-mounted popup,
renamed/reordered latest build and 26.1212 regression. Native services and UI
primitives are mocked; signed-in VS Code was not exercised.

Artifacts: `dist/codex-customizer-0.7.4.vsix` and its `.sha256` sidecar.
Installed extensions and Marketplace were not changed.

## Release 0.7.3

Numbers adapters consecutively per chronological version range as generation 1
through 5. Common implementations are separate from adapter identities; ranges 2
and 4 retain distinct IDs. Newer unregistered versions still use generation 5.
Old named backups remain restorable. All 255 tests passed.

Artifacts: `dist/codex-customizer-0.7.3.vsix` and its `.sha256` sidecar.
Installed extensions and Marketplace were not changed.

## Release 0.7.2

Routes unregistered newer Codex versions to the latest generation, including
bounded or unordered registrations, while retaining structural validation and
rejecting unsupported historical gaps. All 253 tests passed, including future
version Apply/Remove coverage. Generation-local rendering is unchanged.

Artifacts: `dist/codex-customizer-0.7.2.vsix` and its `.sha256` sidecar.
Installed extensions and Marketplace were not changed.

## Release 0.7.1

Uses explicit Codex version ranges to select one history adapter, then validates
only that adapter's structure. Structural changes remain the reason to register
a new generation boundary. No fallback to another generation occurs on mismatch.

All 251 tests passed, including range boundaries, invalid/overlapping registrations,
no-fallback checks and the existing Apply/Remove/rename coverage. Generation-local
discovery and rendering are unchanged; 0.7.0's official-package/browser evidence
is retained below. Installed extensions and Marketplace were not changed.

Artifacts: `dist/codex-customizer-0.7.1.vsix` and its `.sha256` sidecar.

## Release 0.7.0

Separates history adapters by structural generation and adds name-independent
Rspack module/export resolution. Build variants are generation-local metadata;
unknown or ambiguous contracts are rejected. Verified backups remain restorable
after native dependencies change. See `reports/adapter-generations.ja.md`.

All 248 tests and all 63 isolated Windows 26.1212 package checks passed. Chrome
also passed both actual history copies and a package with renamed IDs/exports.
Signed-in VS Code, SSH, and latest other-platform packages remain unverified.
Installed extensions and Marketplace were not changed.

Artifacts: `dist/codex-customizer-0.7.0.vsix` and its `.sha256` sidecar.

## Release 0.6.23

Adds experimental Windows Codex 26.1212.32238 support for filtering, pins and
startup chat, including changed module/export names and the separate atom-hook
chunk. Earlier reviewed profiles remain supported. See
`reports/codex-26.1212-compatibility.ja.md` for the investigation.

All 236 tests and all 63 isolated official-package checks passed. Chrome passed
both history copies in four feature modes (eight pages) using real React and
mocked services. Signed-in VS Code and other latest-build platforms remain
unverified. Installed extensions and Marketplace were not changed.

Artifacts: `dist/codex-customizer-0.6.23.vsix` and its `.sha256` sidecar.

## Release 0.6.20

Includes the 26.1204 compatibility fix and a bold title plus `▷` for the next
startup-chat candidate on both reviewed Rspack builds. The marker uses the same
unfiltered selector as startup navigation, follows history/workspace changes,
and remains available with directory filtering and pins disabled. It is absent
when startup chat is disabled. Rspack revision 26 upgrades verified older patches.

All 229 tests passed. Chromium validated both copies in both builds, plus
startup-only and startup-disabled modes on 26.1204. The marker's appearance was
visually inspected in a mocked page; signed-in VS Code verification is pending.

Artifacts: `dist/codex-customizer-0.6.20.vsix` and its `.sha256` sidecar.

The final marker implementation passed all 63 isolated Windows 26.1204 checks.
Package inspection verified 90 entries and all 32 runtime source files.

## Release 0.6.19

Supports Windows Codex 26.1204.51411 with reviewed query/workspace structures,
updated UI imports, and startup readiness adapted to the atom-backed snapshot.
Codex 26.1201.41126 retains its original profile and generated patch.

All 226 tests passed. Both history copies in each Rspack build passed Chromium
checks using real React and mocked Codex services. Signed-in VS Code testing and
Marketplace publication remain pending. The installed extensions were not changed.

Artifacts are `dist/codex-customizer-0.6.19.vsix` and its `.sha256` sidecar.
Package inspection verified 90 entries and all 32 runtime source files.

The isolated Windows 26.1204 package copy passed 63/63 compatibility checks,
including all seven history combinations, repeated Apply, and exact restoration.

## Release 0.6.14

Adds support for Codex 26.1201.41126. The Windows x64, Linux x64, and macOS arm64
packages each passed all 21 isolated Apply/Remove checks. Popup controls and
startup chat were tested with mocked services in a VS Code WebView.

A clean install passed all 211 tests. `npm audit` reported zero vulnerabilities.
The VSIX contains 89 entries, including all 31 runtime files. An isolated VS Code
profile installed and activated it and verified its user commands.

Artifacts are `dist/codex-customizer-0.6.14.vsix` and its `.sha256` sidecar.
Hosted GitHub Actions and signed-in Codex UI checks are pending.

## Release 0.6.13

Windows Codex 26.1007.21434, 26.1021.22027, and 26.1106.51428 support local and
cloud history pins in the popup and independent startup chat. The split 26.1021
layout follows the packaged entry and runtime references to the history module.
The mixed history adapter preserves each native list, search, and navigation.

The three actual Windows packages passed all 21 isolated Apply/Remove checks
each. The same checks passed on 26.1117.41037 and 26.1123.92249.

## Release 0.6.12

Windows Codex 26.1117.31558 and 26.1117.41037 gain experimental folder scope
and profile-local pin marks inside the history popup. The JavaScript bridge
supplies conversation identity and folder membership. The DOM controls check
for a unique visible history search and keep the native list order. Startup chat
and the popup controls can be enabled independently.

Both historical Windows packages and Codex 26.1123.92249 passed all 21 isolated
Apply/Remove checks each. Both historical popups passed Chromium and isolated
VS Code WebView checks with mocked Codex services. Signed-in Codex testing was
outside these checks.

## Release 0.6.11

The startup-only mode validates the workspace, recent conversation query, and
navigation without loading the pin compatibility checks. The two reviewed
Windows builds from 26.1117 use the same startup profile. Both require the
directory filter setting to be off. Remove uses the existing verified backup
even if the startup or pin checks would reject a new patch.

The two actual Windows VSIXs passed all seven startup-only checks on isolated
copies, including generated imports, idempotence, and byte-for-byte restoration.
Both still report the directory filter as unsupported, and all three modes
restored the original files. Chromium with mocked Codex services confirmed a
single navigation to the latest chat in the workspace, with restored routes,
drafts, and empty history preserved. All 203 repository tests passed. Live
installed VS Code verification is pending.

Version **0.6.10** addresses all three uncommitted-code review findings:
preserve shorthand row imports, constrain untracked external references, and
resolve project initialization against the module binding instead of its name.
Only bindings proven by matched declarations/assignments/imports may rename;
untracked references remain fixed. Full-module lexical resolution excludes
shadowed and captured local dependencies. Managed header revision is 17.


Version **0.6.9** fixes the 26.1123.92249 React factory binding (_rt / We).
Versions 0.6.7–0.6.8 incorrectly used the compiler helper (grt / q), causing
the user-reported ChatGPT error screen with q(...).useEffect is not a function.
Previous browser mocks supplied React under that wrong name, so prior passing
checks did not establish runtime compatibility. Those releases are superseded.
Profiles now validate against the native memo namespace initialization, and
tests use native React/compiler factories with distinct contracts. Header
revision 16 upgrades verified previous patches on Apply.


Version **0.6.8** adds reviewed structural matching for build-generated binding
names and selected public exports. It preserves lexical scope, shared references,
properties, literal values and module edges; ambiguous or unsupported graphs stop
before writes. Other imported public exports are still checked against reviewed
names. Structural profiles are generated by scripts/build-structural-profiles.cjs
after fixture review, shipped as structural-profiles.json, and included in the
compatibility checker fingerprint. Managed header revision is 15.


Version **0.6.7** adds the reviewed Codex **26.1123.92249** header, workspace
catalog, pin, and startup-navigation bindings. Older supported layouts remain
available. Local validation uses isolated copies; installed Codex files are
read only during development.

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

## 0.6.7 local verification (2026-12-03)

- Windows unit/regression suite: **177 passed**, 0 failed.
- Chromium with React passed actual 26.1123.92249 header/history/search rendering, all/cwd, saved pins, bulk unpin and current-chat pin controls, with no React errors.
- Startup browser checks passed both directory-filter modes, query readiness, once-only StrictMode navigation, and preservation of restored routes, drafts, and empty cwd history.
- Installed Windows Codex files were read only. An isolated repository copy used hash-verified pristine JavaScript backups and normalized CSS for its baseline. All **21/21** combined, directory-only, and startup-only Apply/Remove checks passed, including generated import resolution, idempotence, and exact restoration.
- Package: dist/codex-customizer-0.6.7.vsix (75 entries); SHA-256 5c108c1fe5170a1d3ee78ecca38912cd4806c7369b1cf9458ba4a127362fadf7.
- Installed-VSIX UI/restart checks, Remote-SSH, and hosted platform CI remain pending. No installed extension files, settings, remote services, or publication state were changed.

## 0.6.8 local verification (2026-12-03)

- Windows: **186 tests passed**, 0 failed. Coverage includes local/function renames across three reviewed layouts, whitespace/comments, catalog/navigation public aliases, scope capture, common-name collisions, changed data/operators/properties, missing exports, ambiguous candidates, same-path export updates, idempotence, and byte-exact restoration.
- Chromium/React passed rebuilt 26.1123.92249 header/history/search, all/cwd, saved pins and bulk-unpin controls. Startup checks passed both modes, query readiness, once-only StrictMode navigation, restored routes, drafts and empty cwd. Browser imports/services are mocks; reviewed native header functions execute.
- An isolated copy of actual Windows 26.1123.92249 files passed **21/21** Apply/Remove checks. A separate copy with renamed header bindings passed **21/21**, including generated import resolution and exact restoration. Read-only preflight of the installed bundle also passed. No installed files or VS Code settings were changed.
- VSIX: dist/codex-customizer-0.6.8.vsix, **78 entries**, 408.56 KB. Archive inspection verified all **22 root runtime source/data files** against workspace bytes, including structural-profiles.json, and excluded development artifacts.
- SHA-256: 710927e7f2664a065c7741acc3e93b539dd5d138401245815a3c445a296892ad. Sidecar: dist/codex-customizer-0.6.8.vsix.sha256.
- Real installed-VSIX UI/restart checks, Remote-SSH and hosted platform CI remain pending. Other module export renames and class/id/literal changes still require review; the fallback is limited to reviewed graphs.

## 0.6.9 local verification (2026-12-03)

- Root cause confirmed in the local Codex error-boundary log: q(...).useEffect is not a function. Read-only inspection showed the installed header had already been restored to its verified original after Remove.
- **189 Windows tests passed**. New tests execute the generated startup wrapper against extracted native React/compiler implementations, reproduce the old failure, and verify exact/rebuilt layouts and both filter modes. React factory profiles must match the namespace used by the native memo initializer.
- A verified faulty revision-15 patch upgrades to revision 16, remains idempotent, and restores the original header bytes on Remove.
- Browser checks passed both normal and rebuilt 26.1123.92249 headers with separate compiler and React mocks; startup, filtering, history/search, and pin controls passed.
- Actual Windows bundle files in an isolated repository copy passed **21/21** generation, import-resolution, idempotence, and restoration checks. This is not a live installed-VSIX acceptance test.
- VSIX: dist/codex-customizer-0.6.9.vsix, **78 entries**, 408.96 KB. Verified all **22 root runtime source/data files** against workspace bytes and excluded development fixtures/scripts.
- SHA-256: 62ba19215b9eeb1513c1261db25aa94e03bb5f853a4c0bda66f25b63e891f53d. Sidecar: dist/codex-customizer-0.6.9.vsix.sha256.
- No installed extensions, settings, or live window state were changed by the agent. User installation/reload and live verification remain pending.

## 0.6.10 local verification (2026-12-03)

- **200 Windows tests passed**. The review regressions exercise explicit/shorthand import ESM linking across all three reviewed layouts; swapped host fallback order; undefined/renamed untracked helpers; shadowed parameters, block/catch/loop/class-static locals; captured registry dependencies; valid lazy module assignment; and revision-16 patch upgrade with exact restoration.
- Renaming in partial rebuild fixtures is now restricted to the independently anchored module bindings; unresolved dependency names remain unchanged. Opaque substitutions are separate negative cases.
- Chromium/React passed rebuilt 26.1123.92249 filtering, history/search, saved pins, bulk unpin, and startup behavior in both modes. Native React/compiler contract regressions also passed.
- Read-only installed-bundle preflight passed. Actual Windows bundle files in an isolated repository copy passed **21/21** Apply/Remove checks, including import resolution, idempotence and exact restoration. Installed files/settings were not changed.
- VSIX: dist/codex-customizer-0.6.10.vsix, **79 entries**, 411.7 KB. Verified all **23 root runtime source/data files** against workspace bytes, including binding-scopes.js and structural-profiles.json. Development fixtures/scripts are excluded.
- SHA-256: e9ffb9a2f4f451e519da93ebf47eadbb213e5db227ed39e6bf683ab67d3dd798. Sidecar: dist/codex-customizer-0.6.10.vsix.sha256.
- Installed-VSIX UI/restart acceptance, Remote-SSH and hosted platform CI remain pending. No install, publication or commit was performed.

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
npm run package -- --out dist/codex-customizer-0.6.14.vsix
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
- VSIX: `dist/codex-customizer-0.6.6.vsix` (75 entries). Verified identity/version, default-off setting, all 18 runtime JavaScript files against source bytes, and development exclusions.
- SHA256: `95C418B2B9295FBA4EB7F2C29C4EB35408CE8B37191C1B715172725AEDA22C4E`. Sidecar: `dist/codex-customizer-0.6.6.vsix.sha256`.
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
