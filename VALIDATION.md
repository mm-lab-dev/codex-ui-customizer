# Customization validation

## Windows Codex 26.1218.51550 — 0.7.6 — 2026-12-23

All 267 tests and 63 isolated package checks passed across seven combinations.
The history manager from the 0.7.5 release VSIX applied revision 30 to both
history copies. Revision 31 replaced the triangle with the blue bar on Apply.
Repeated Apply left the result unchanged and Remove restored both originals.

Chrome passed eight pages across both copies and four modes. The native row
stub ignores `titleSuffix`. Combined mode checked the three-row home preview,
four-row popup, folder names and path tooltips, scope switching and blue bar.
Native services were mocked. Signed-in VS Code and Remote-SSH remain untested.

The VSIX manifest reported 0.7.6. All 53 files checked (src, package.json,
CHANGELOG.md and README.ja.md) matched the working tree byte for byte.
The SHA-256 sidecar matched the archive. Local results are in
`.tmp/076-tests.log` and `.tmp/076-checks.json`.

## Windows Codex 26.1218.51550 — 0.7.5 — 2026-12-23

The isolated Windows x64 package improved from 51/63 to 63/63 checks across
seven combinations. Repeated Apply and byte-exact restoration passed in each.
Chrome passed both copies in four modes and both 26.1215 copies in combined mode,
using real React with mocked native services. After moving the contract code
into the generation 5 adapter, regenerated profiles were identical, all 267
tests passed and the latest combined browser check passed again.
Local results are in `.tmp/1218-fixed.json` and `.tmp/1218-final-tests.log`.
All 51 runtime and manifest files matched the packaged VSIX byte for byte.

## Windows Codex 26.1215 and resilient discovery — 0.7.4 — 2026-12-18 (Asia/Tokyo)

All **261 tests passed**. Four reviewed Rspack versions cover simultaneous
module/export renaming, reversed namespace declarations and relocated/merged
chunks. Meaningful field changes, conflicting definitions and mixed dependencies
remain rejected. Discovery failure is shared within one feature operation and
retried on the next request after a chunk changes.

The official Windows x64 **26.1215.22330** isolated package passed **63/63** checks:
all seven feature combinations, generated-code validation, idempotent Apply and
byte-exact Remove. Logs: `.tmp/1215-fixed-check.json`, `.tmp/1215-all-tests.log`.
A Windows EPERM on a temporary state-file rename occurred in an intermediate
suite run; the unchanged final rerun passed all tests.

Chrome verified both native history copies in all four modes, both copies after
ID/export renaming and import reordering, and both native 26.1212 copies in
combined mode: 12 pages. The new native search function executes React.useId;
popup mocks use a body portal. Services, input primitive and popup trigger remain
mocked. Signed-in VS Code, Remote-SSH and current Linux/macOS packages were not
exercised. See `reports/codex-26.1215-compatibility.ja.md` for details.

The 0.7.4 VSIX was built successfully; all 50 runtime/manifest files match the
working tree byte-for-byte. SHA-256:
`e9d711659300096a5f8e47791b272417ebeec46475551ca462430e655f24c61e`.

## Consecutively numbered range adapters — 0.7.3 — 2026-12-16 (Asia/Tokyo)

Each of the five chronological version ranges now has its own numbered adapter,
`generation-1` through `generation-5`. Ranges 2 and 4 have distinct adapter IDs
and entry modules even though they reuse implementation helpers. Shared processing
is under `implementations/`; its names do not identify adapter generations.
The module resolver no longer assigns a structural generation ID.

Range validation rejects reused, skipped or chronologically reversed numbers.
Status and new backup records use numbered IDs. Older named backups remain
restorable, including without version metadata. Valid version metadata is used
only to label older backups in status and never authorizes restoration.

All **255 tests passed**, including distinct IDs for ranges 2/4, invalid numbering,
renamed-module Apply/repeat/status/Remove, future-version selection of generation 5,
and old named-backup labeling/restoration. Local log:
`.tmp/numbered-generation-tests.log`. Official-package/browser checks were not
repeated for this adapter identity and module-organization change.

## Unregistered newer versions — 0.7.2 — 2026-12-16 (Asia/Tokyo)

Unregistered newer Codex releases select the latest generation, including when
the latest registered range is bounded. The latest is determined by its numeric
lower bound, independently of registration order. Invalid versions, old unsupported
versions, historical gaps and overlapping registrations remain rejected. The
selected adapter's structural validation and no-fallback behavior are unchanged.

All **253 tests passed**, including bounded/unordered ranges, upper-bound equality,
future version selection with structural rejection, and Apply/repeat/status/Remove
on the renamed latest Rspack fixture reporting future Codex version `27.1.1`.
Log: `.tmp/latest-generation-tests.log`. Generation-local discovery/rendering
is unchanged; official-package/browser checks were not repeated for this policy change.

## Version-range adapter selection — 0.7.1 — 2026-12-16 (Asia/Tokyo)

Structural changes still define generation boundaries, but runtime adapter
selection now uses the installed Codex version and `generation-ranges.json`.
Ranges include their minimum and exclude their maximum; the latest is open-ended
until a new structural generation is registered. Only the selected adapter's
probe is called. A mismatch never falls back to a different generation.

All **251 tests passed**, including the prior generation/rename/restore coverage,
numeric version comparison, every registered boundary, invalid and out-of-range
versions, overlapping/reversed/unknown adapter registrations, and proof that a
mismatch does not call another generation's probe. Fixtures now declare their
actual generation's version. Verified-backup restoration still needs no version.

The per-generation discovery/rendering code is unchanged from 0.7.0; its earlier
63 official-package checks and 10 browser pages are recorded below. Those full
package/browser checks were not repeated for this routing-only change.
Local test log: `.tmp/version-range-tests.log`.

## Structural adapter generations — 0.7.0 — 2026-12-16 (Asia/Tokyo)

History integration now selects one of four structural generations, independently
of Codex version numbers: mixed ESM history, historical ESM popup, native ESM
header, and Rspack history. Generation probes must match uniquely. Status and new
backup records identify the adapter; Rspack status also identifies its variant.
The frozen sidebar implementation is isolated for migration only.

Rspack discovery follows bounded startup reachability without the previous
three-level cutoff. A lightweight index narrows the actual Windows package to
19 candidate/dependency files. AST analysis then normalizes loader-owned IDs and
reviewed producer exports, follows import edges, and checks dependency consistency.
The renderer receives resolved references and capabilities instead of version
branches. Unknown data/logic changes and unresolved ambiguity remain unsupported.

All **248 tests passed**. They include all prior generations, full ID/export
renaming in three Rspack builds, moved/merged producers, generated workspace
execution, import-edge disambiguation, conflicting definitions, bounded cyclic
traversal, generation selection with unrelated version numbers, Apply/repeat/
status/Remove, restoration after a dependency changes generation, and independent
pin application when the workspace contract is unsupported.

The actual Windows 26.1212 package passed **63/63 isolated checks**. Chrome with
real React and mocked services passed both native history copies in four modes
and both copies in a fixture package with all module IDs and reviewed exports
renamed (**10 pages**).
Signed-in VS Code, SSH and latest Linux/macOS packages were not exercised.
Installed extensions were not changed.

Architecture and extension criteria: [Japanese design notes](reports/adapter-generations.ja.md).
Local evidence: `.tmp/generation-tests-final.log`,
`.tmp/generation-1212-final-result.json`, `.tmp/generation-1212-combined/`,
and `.tmp/generation-renamed-browser/`.

The 0.7.0 VSIX contains 101 entries. All 43 runtime files and the manifest
match the repository. SHA-256:
`91452ff5edb2d4dd1d76cfba7307b6175e2f79cdeccf8757445ef3f943aa3f00`.
The compatibility checker's tree hashing now uses batches of 32 streams with
deterministic output order; all 10 checker tests passed after that change.

## Codex 26.1212 compatibility — 0.6.23 — 2026-12-16 (Asia/Tokyo)

The latest stable Windows x64 Marketplace package was resolved as 26.1212.32238
(Marketplace lastUpdated: 2026-12-15T09:39:39.69Z). Its VSIX SHA-256 is
`aef377cae5131fd4bb7e508d57d0a1ba66fe3bc0e37c3fc62cb785b22836fecd`.
The original 0.6.22 code passed 51/63 isolated checks: CSS, file links and plain
text paste worked, while every selected history feature was unsupported.
The first failure was `Unsupported IDE Rspack query module structure`.

The fix adds a separate reviewed profile for the new history, query, workspace,
router, scope and route factories. It follows the separately loaded atom-hook
chunk and uses the new exports. The 26.1204 snapshot readiness contract remains
valid. Previous profiles and their generated output remain supported; unknown
and mixed dependency profiles are rejected.

All **236 tests passed**, including the three Rspack builds, all seven history
feature combinations, highlight toggles, idempotence, exact restoration, mixed
dependency rejection and waiting for idle loaded history before startup navigation.
The actual 26.1212 Windows package passed **63/63 isolated checks** after the fix.
Chrome with real React and mocked Codex services passed both reachable history
copies in combined, startup-only, startup-disabled and highlight-disabled modes
(eight pages). The browser harness was updated for the new native export names,
header dependencies and dated rows. Signed-in VS Code UI and other platforms
were not verified. Installed extensions were not modified.

Detailed Japanese investigation: [Codex 26.1212 compatibility report](reports/codex-26.1212-compatibility.ja.md).
The 0.6.23 VSIX contains 90 entries; all 32 runtime files and package metadata
match the repository. SHA-256:
`92043b06c8caca6564099f8dc65e560633645a345fb71f9cf421b2fe9b83704b`.
Local raw evidence: `.tmp/codex-1212-before.json`, `.tmp/codex-1212-after.json`,
`.tmp/tests-1212.log`, and `.tmp/rspack-26.1212-*` browser outputs.

## Optional startup highlight — 0.6.22 — 2026-12-09 (Asia/Tokyo)

Added machine-scoped `startupChat.highlightEnabled` (default true). The setting
is passed through Apply, inspection, and independent-feature fallback into the
Rspack adapter, with revision 28 including its effective value. Disabling it
removes both the bold title and triangle without changing startup navigation.
The setting is listed as restricted in untrusted workspaces.

All **232 tests passed**. Both Rspack fixture builds exercise on/off/on transitions
with and without directory/pin controls, status inspection, idempotence, and exact
restoration. Chromium validated disabled highlighting while startup still opens
the correct chat, with no triangle or bold title and the other controls retained
(both copies in both builds). Enabled highlighting also passed both 26.1204 pages.
Installed extension files were not modified.

## Smaller startup marker — 0.6.21 — 2026-12-09 (Asia/Tokyo)

Reduced the triangle from 12px to 10px; the title remains semibold. Rspack
revision 27 ensures Apply refreshes previously installed patches. All 229 tests
passed, along with both 26.1204 Chromium history pages using an isolated package
copy. Installed Codex files were not modified.

## Startup candidate marker — 0.6.20 — 2026-12-09 (Asia/Tokyo)

On Codex 26.1201.41126 and Windows 26.1204.51411, startup-enabled rows now display
`▷` and a semibold title, with a localized hover description. Candidate identity
comes from the existing startup selector over the full native conversation list,
before directory filtering or pin ordering. A React context updates both the home
list and popup after metadata/workspace changes, even after the one-shot startup
navigation ends. Duplicate remote-host IDs do not inherit a local marker.

The startup-only adapter also wraps rows without showing directory or pin
controls. Disabled startup produces no marker. Rspack revision 26 regenerates
verified previous patches, and startup-only now validates the route dependency
used by its row UI.

All **229 tests passed**, including marker identity/update/disabled behavior and
verified-previous-revision upgrade/restoration. Chromium passed both history
copies for both builds in combined mode and both 26.1204 copies in startup-only
and startup-disabled modes (eight pages). Checks include the triangle text,
computed title font weight, popup identity, update after navigation, no duplicate
navigation, and absence of disabled controls. The resulting dark-theme mocked
page was also visually inspected. Signed-in VS Code verification remains pending.

The isolated Windows 26.1204 package copy also passed **63/63 compatibility
checks** with the final marker implementation, including startup-only mode,
idempotence, and exact restoration. Local report:
`.tmp/compat-26.1204-0.6.19/inspection-rWXiMH/result-0.6.20.json`.
The 0.6.20 VSIX has 90 entries; all 32 runtime files match the repository.
Checksum is recorded in `dist/codex-customizer-0.6.20.vsix.sha256`.

## Codex 26.1204 compatibility — 0.6.19 — 2026-12-09 (Asia/Tokyo)

The Windows Codex 26.1204.51411 query now returns an atom-backed snapshot with
`isFetched`, `isLoading`, and `isFetching`, instead of a query result with
`isSuccess`. The reviewed profile normalizes readiness for startup navigation
and resolves the new atom-hook and native-row module IDs. Workspace and query
dependencies are checked against the same reviewed profile. The 26.1201 profile
and its generated output remain unchanged.

All **226 repository tests passed**. New regression fixtures cover both reviewed
Rspack builds, all seven enabled history feature combinations, repeated Apply,
exact restoration, changed/mixed dependency rejection, and startup waiting for
loaded, idle metadata before one local-workspace navigation.

Chromium checks passed for both reachable history copies in both builds
(four pages), with mocked Codex services and real React. Checks include home and
popup filtering, original SVG pins and hover visibility, host-aware persistence,
menus, header pins, native search, and startup navigation using the correct
snapshot shape for each build. Signed-in VS Code testing remains pending.

An isolated repository copy of the installed Windows 26.1204 package (1,206
inspection files) passed **63/63 compatibility checks** across all seven history
feature combinations: all six feature statuses, generated-code validation,
idempotence, and byte-for-byte restoration. Results are recorded locally in
`.tmp/compat-26.1204-0.6.19/result.json`.

The 0.6.19 VSIX contains 90 entries and all 32 runtime source files match the
repository. Tests, scripts, and temporary artifacts are excluded. Package and
checksum: `dist/codex-customizer-0.6.19.vsix` and its `.sha256` sidecar.
Installed extension files were read only; generated files stay in the repository.

## Final release preparation — 0.6.1 — 2026-12-01 (Asia/Tokyo)

README troubleshooting now distinguishes old locks left by 0.5.0/0.6.0 from new
renewable leases. It documents the exact status/recovery commands, local-storage
confirmation, closed-window requirement, refusal cases and retry/reload steps.
The 35-second limit is per lock acquisition, not an overall queue timeout.

Latest code validation: **137 tests passed** on Windows; dependency audit:
**0 vulnerabilities**. Runtime dependency and packaged-source checks include
proper-lockfile and its transitive dependencies. Artifact and checksum are in
`dist/codex-ui-customizer-0.6.1.vsix` and `dist/SHA256SUMS`.

Progress notifications were confirmed by the user earlier. The renewed lease
protocol and recovery UI have automated coverage but still require a live VS Code
smoke test. Linux/macOS CI execution remains pending; preparation does not imply
those checks passed or authorize Marketplace publication.

## 0.6.1 renewable-lock migration — 2026-12-01 (Asia/Tokyo)

This supersedes the PID-only automatic-recovery prototype recorded below.
Common customization and file-link resource locks now use proper-lockfile 4.1.2
with the same `operation.lock` path (a directory in the new protocol). Old wx
writers see EEXIST and do not run concurrently. All processes use a 5-second
heartbeat and 30-second stale threshold, with a 35-second acquisition timeout.

Async-local checks cover both outer and nested leases before state, backup and
asset writes/renames. Compromise, expiration or directory identity replacement
stops subsequent writes. Release and exit cleanup also check directory identity.
Same-process requests serialize by canonical directory. These are advisory lease
checks using device/inode identity and a per-acquisition token, avoiding Unix
birthtime/ctime fallback assumptions. These are not kernel fencing:
arbitrary suspension between a check and a filesystem
call cannot be made atomic by this protocol. Shared/synced storage is unsupported.

Legacy files (including unreadable or host-unknown metadata) are never reclaimed
automatically. Recover Legacy Locks is an explicit modal command requiring the
operator to confirm machine-local, non-shared storage and close other windows.
It probes the PID only after confirmation and retains active/unverifiable owners,
non-regular files, changed metadata and old recovery guards. It uses a separate
renewable recovery lease, then preserves state and backup data. Both the common
and file-link legacy locations are discovered. Cancellation performs no writes.

Show Target and Status bypasses the write queue/lock and reads state without
migrating it. It reports both lock locations and available host/PID metadata.
Inspection during a running operation is a diagnostic snapshot, not a transaction.

**137 tests passed** on Windows, including actual SIGKILL recovery, stale lease
reclamation, multiple-process contention, heartbeat renewal, expired/replaced
ownership checks, nested guards/progress, legacy retention, confirmed recovery
through the command UI mock, and state/backup preservation. Dependency audit and
package checks are recorded during packaging. A Windows/Linux/macOS Node 22 CI
matrix is added; Linux/macOS runs remain pending until pushed. No installed
extension or customer files were modified.

## 0.6.1 progress presentation — 2026-12-01 (Asia/Tokyo)

Manual Apply/Remove start a VS Code progress notification before entering the
operation queue. Local queue waits and cross-window lock waits have distinct
messages with elapsed seconds; acquisition restores the generic operation label.
Automatic checks use Window/status-bar progress. No per-feature stages or
cancellation controls are exposed; existing result/reload/log actions remain.
Progress timers stop on success, failure or extension disposal.

**126 tests passed**, no failures or skips. The VS Code API mock verifies progress
location/lifetime, Japanese labels, local and cross-window waiting, elapsed time,
feature errors and lock timeouts. Actual VS Code notification rendering remains
a manual check. The lock-recovery prototype described below was superseded by
the renewable-lock protocol above. Cross-platform CI remains a publication gate.

## Superseded 0.6.1 PID-only recovery prototype — 2026-12-01 (Asia/Tokyo)

The shared control lock now reads the existing 0.5.0 owner metadata and probes
its PID. It reclaims the lock only when the OS reports ESRCH (no such process).
Elapsed time alone never authorizes recovery. Live PIDs, permission-denied
probes and malformed metadata remain protected.

An exclusive recovery guard serializes reclaimers, and the owner is checked
again under that guard before unlinking. Shared suspension state and customization
backups are untouched. If recovery itself is interrupted while holding its guard,
that guard is retained conservatively; unknown ownership and PID reuse are also
not automatically resolved.

Tests terminate an actual child lock owner, verify saved-state preservation and
subsequent acquisition, and exercise concurrent reclaimers, active owners,
permission-denied probes and an interrupted recovery guard. Existing cross-process
contention and malformed-lock tests remain in place. No files in the affected
user's environment were accessed or changed.

Final suite: **122 passed**, no failures or skips. The lock/recovery suite also
passed eight consecutive runs, including separate-process recovery contention.
Transient Windows access errors during deletion are retried without reclaiming
an unverified owner. Distribution artifact: `dist/codex-ui-customizer-0.6.1.vsix`.

## Final release preparation — 0.6.0 — 2026-12-01 (Asia/Tokyo)

- The user confirmed that the corrected pin controls work after installing the
  updated VSIX in VS Code with Codex 26.1120.50957.
- Final unit checks: **117 passed**, no failures or skips. Dependency audit:
  **0 vulnerabilities**, including development dependencies.
- Package/lockfile/VSIX versions are 0.6.0. The package contains the corrected
  revision 10 adapters and both README images; development files are excluded.
- Release artifact: `dist/codex-ui-customizer-0.6.0.vsix`. Its SHA-256 checksum is
  recorded in `dist/SHA256SUMS`. Publication, push and tagging are separate steps.

## 0.6.0 pin-state query correction — 2026-12-01 (Asia/Tokyo)

The first 26.1120 adapter selected `Dy`/`jDn`, whose query data is a `{value}`
envelope. The pin codec expects the saved value itself. This made the pin state
invalid and disabled both history and header controls. The corrected adapter
selects `xbt`/`MDn`, the native value-selecting equivalent of the old `ly` query.

Regression coverage executes the real native query selectors for empty, pinned
and unpinned state and checks which exported query the generated adapter imports.
Earlier browser mocks already supplied the unwrapped value, so the previous
browser checks could not expose this integration error.

Patch revision 10 migrates already-installed revision 9 assets on Apply, retaining
the same saved pin key and verified original backup. Upgrade/idempotency/exact
restoration tests cover the previously generated 26.1120 revision 9 header.

**117 unit tests passed**, no failures or skips. The new header browser harness
and trusted pointer/focus/full-document persistence checks also passed with the
corrected adapter and mocked host services.

## Release 0.6.0: Codex 26.1120.50957 compatibility — 2026-12-01 (Asia/Tokyo)

The workspace catalog and native header bindings changed after 26.1111.21308.
A second reviewed adapter verifies the new catalog exports and exact hashes of
the native header, preview, merged-list and history functions before patching.
The original layout adapter and persistent pin key remain unchanged; the pin
query correction above advances the managed patch revision to 10.

0.5.0 has been released; this compatibility update is packaged separately as
`dist/codex-ui-customizer-0.6.0.vsix`. Earlier 0.6.x headings below describe
unpublished development iterations, not this release's version history.

- **115 unit tests passed**, including new-version apply/idempotency/exact
  restore and changed-catalog/header rejection.
- Both versions passed the browser harness using their real native header,
  history/search and preview functions with mocked host services and row widgets.
- The new version passed trusted pointer/keyboard and fresh-document pin
  persistence checks with the mock persistent host.
- Discovery succeeded against the installed 26.1120.50957 assets read-only;
  applying and restoring copied assets under `.tmp` produced exact originals.
- No installed Codex files were modified. Live VS Code reload and Remote-SSH
  validation remain manual.

## Release preparation — 0.5.0 — 2026-12-01 (Asia/Tokyo)

Unpublished 0.5.x/0.6.x work is consolidated into release 0.5.0. Internal patch
revisions and recovery fixtures remain unchanged. Earlier headings below record
development iterations, not published releases.

- Unit tests: **113 passed**, no failures or skips.
- Dependency audit: **0 vulnerabilities**, including development dependencies.
  The scoped vsce minimatch override leaves the packaged file list unchanged.
- Both README illustrations were rendered and visually checked with sample data.
- Built `dist/codex-ui-customizer-0.5.0.vsix`; checked package/manifest versions,
  both image assets, rewritten README image URLs, and exclusion of repository
  tests, scripts, caches, and release outputs. SHA-256 is in `dist/SHA256SUMS`.
- No Marketplace publication, push, tag, or installed-extension modification.
  Manual VSIX and Remote-SSH checks remain the prepublication checklist.

## Unified pin appearance — 0.6.7 — 2026-12-01 (Asia/Tokyo)

Header pins now use exactly the list control's background, color and SVG styling:
transparent background and accent-colored fill when pinned. The header retains
its separate always-visible behavior and stays clickable after unpinning. The
scope toggle keeps its #173e76 selected background.

Existing unit assertions compare header/list styles and SVGs; the browser harness
compares computed header/list colors, transparent background and filled paths
while also checking synchronized saved state and the unpin/refetch regressions.

`node --test test/*.test.js`: **113 passed**, no failures or skips. The IDE
browser harness passed with the shared appearance and header visibility checks.

## Header pin after unpin — 0.6.6 — 2026-12-01 (Asia/Tokyo)

Header controls no longer carry the row-only `data-cuc-pin-control` marker, so
unpinning cannot subject them to row-hover hiding. The header focus-visible rule
still provides a keyboard focus indicator. List controls retain existing CSS
visibility behavior.

The active route retains its last confirmed execution host while resolution is
temporarily unavailable. The keyed saved-conversation component retains the
last confirmed metadata while its query refetches. Changing the route or host
remounts the component, discarding that cache and preventing a stale target.
Canonical saved IDs returned by the native route lookup are preserved.

`node --test test/*.test.js`: **113 passed**, no failures or skips. The browser
harness verifies header pin/unpin and re-pin with metadata absent, remote unpin
with host resolution absent, computed visibility/pointer events, canonical route
aliases, and no stale control on unloaded/non-chat routes. Existing trusted
pointer/keyboard and full-document persistence checks pass. Upgrade/idempotence/
exact restoration from the 0.6.4/0.6.5 header revision is covered. Browser host
services and low-level rows are modeled; the installed extension is unchanged.

## Directory filter default — 0.6.5 — 2026-12-01 (Asia/Tokyo)

`directoryFilter.enabled` defaults to true in the manifest and the controller's
fallback. The integration suite now checks Apply with the setting absent; the
existing explicit-disable and Remove/suspension checks remain. Legacy fixtures
without the IDE header explicitly disable the feature. Rendering code and pin
storage are unchanged.

`node --test test/*.test.js`: **112 passed**, no failures or skips.

## Dark scope selection and active-chat pin — 0.6.4 — 2026-12-01 (Asia/Tokyo)

Selected all/cwd buttons now use #173e76 with white text. A saved local
conversation's header shows its pin control in the trailing slot, while scope
controls remain inside history. Unlike row controls, the header pin is always
visible even when unpinned; selected header pins use the same dark background.

The header adapter uses the native local-conversation route match, explicit
hostId query parameter or native host resolver, and live saved-conversation
metadata. No button is retained for unloaded conversations or non-chat routes.
The same pin component, shared busy map and verified persistent save adapter
serve both header and list controls.

`node --test test/*.test.js`: **111 passed**, no failures or skips. The actual
IDE-header browser harness verifies #173e76 computed styles, a visible unpinned
header action, header-to-history and history-to-header synchronization, saved
host identity on route changes, and absence of stale header targets. The trusted
mouse/focus and full-document restart checks also pass. Version 0.6.3 header
upgrade/idempotence/original restoration is tested; pin storage keys and contents
are unchanged by this UI upgrade. Native host services and low-level rows remain
modeled in browser checks; the installed extension is not modified by them.

## Durable IDE pin storage — 0.6.3 — 2026-12-01 (Asia/Tokyo)

The inspected `out/extension.js` constructs IDE host services with
`applicationState` but without `pinnedThreads`. In the shared renderer, the native
pin query returns an empty list when that service is absent; its native save
helper also silently does nothing. The higher-level action can therefore return
success after updating only its optimistic query cache. This explains the user's
pins disappearing when reopening VS Code. Earlier claims that the dedicated
native pin action established persistence in this IDE were incorrect.

The adapter now checks service availability. A dedicated service is used only
when present, with a subsequent list read confirming the result. Otherwise the
adapter uses the IDE's supported persistent applicationState path and native
queued global-state updater (`Fmt`). Each update reads current persisted data,
checks write success and reads back the expected pin identity. The owned key
`codex-ui-customizer.pins.v1` contains a versioned list of host/conversation IDs.
IDs from different execution hosts remain separate. Invalid records are not
overwritten, and load/save failures are surfaced. Remove restores the UI without
deleting these records.

The host's `O2.write` awaits `q2.update`, whose ordinary-key path awaits
`this.storage.update`. Activation constructs `q2` with `context.globalState`.
Thus this path reaches VS Code's persistent extension state rather than merely
the renderer's query cache.

Regression evidence:

- The actual IDE-header browser harness now models an absent dedicated pin
  service. It asserts that pinning writes through applicationState and never
  calls the ineffective native action, including failed-save/retry checks.
- The trusted-input browser check destroys the entire document/runtime and
  reloads it with an empty native pin cache. It confirms the pin is restored
  through the modeled persistent host service. Browser storage models only the
  host service in the harness; production fallback pins are not in localStorage.
- The reviewed IDE application's actual applicationState service class is tested
  against repository-local disk state. A new service and helper instance read
  the saved pin back; write failure reports failure and preserves the saved pin.
- Schema/host separation, corrupt state protection and exact 0.6.2 header
  upgrade/restoration are covered by automated tests.

The installed Codex files and real application state are not changed by these
checks. A real VS Code restart is still an interactive confirmation after installing
the update. Pins already lost when an older window closed cannot be recovered
from that discarded cache.

`node --test test/*.test.js`: **109 passed**, no failures or skips. The header
harness passed at requested widths of 800px and 380px; the trusted-input/full
document restart check also passed. The installed header was inspected read-only
and is recognized as an upgradeable previous revision.

## Scope placement and ghost-pin correction — 0.6.2 — 2026-12-01 (Asia/Tokyo)

The labels are all / cwd. The native route predicate determines scope placement:
home uses the header trailing slot, while an open conversation shows the control
only inside the history popover. Scope persistence is unchanged.

Pin visibility now uses managed stylesheet selectors for actual row `:hover`,
keyboard `:focus-visible`, pinned, busy and error states. The header no longer
stores hovered/focused flags in React. This avoids stale state after native row
reordering or mouse-origin focus. Styles are appended to the existing managed
Codex CSS assets; no style tags or CSP changes are introduced.

- `node --test test/*.test.js`: **105 passed**, no failures or skips. Includes
  managed-CSS integration, prior header upgrades and exact restoration.
- The IDE-header browser harness verifies home/conversation/history transitions,
  a single correctly placed scope control, lowercase labels, search, layout,
  saved scope, pin ordering and save/retry behavior.
- `scripts/verify-pin-pointer-browser.cjs` uses trusted Chromium DevTools Protocol
  mouse/keyboard input against that header harness. It unpins a top row while
  keeping the pointer stationary as the row moves, checks no ghost control,
  restores mouse-origin focus and verifies the outline remains hidden, verifies
  Tab focus and actual hover/leave visibility, and confirms pins stay filled.
  The check uses only repository-local HTML, profiles, screenshots and logs.

```powershell
node scripts/verify-ide-directory-filter-browser.cjs 'C:/Program Files/Google/Chrome/Application/chrome.exe'
node scripts/verify-pin-pointer-browser.cjs 'C:/Program Files/Google/Chrome/Application/chrome.exe'
```

The pointer regression depends on the generated header harness HTML from the
first command. Native host services and low-level rows remain modeled; this
does not apply changes to the installed Codex extension.

## Selected scope and hover pins — 0.6.1 — 2026-12-01 (Asia/Tokyo)

The toggle is All / cwd. `aria-pressed` and `data-selected` track the active
choice; theme button background/foreground, a focus-color inset border and font
weight distinguish it visibly. The cwd tooltip retains the current workspace
path explanation.

Pins use code-native outline/filled SVGs. A row's mouse and focus state reveal
unpinned controls; keyboard focus remains reachable while hidden. Mouse leave
and focus departure hide them again. Pinned, busy or error controls stay visible.
Hidden controls retain their 26px slot with opacity zero and no pointer events,
so row titles do not shift and invisible controls do not intercept clicks.

The actual IDE-header browser harness verifies selected contrast before and after
scope changes, hidden idle pins, outline-on-hover, hiding on mouse leave,
keyboard focus/blur, and always-visible filled pinned controls. Existing search,
layout, ordering, duplicate-click and error/retry checks still pass. An additional
upgrade test loads the exact 0.6.0 patch and verifies update, idempotence and
original restoration. Live host services and the complete native row CSS are
still outside the modeled browser harness.

`node --test test/*.test.js`: **104 passed**, no failures or skips. The actual
IDE rendering harness passed at requested viewport widths of 800px and 380px.

## Pins, scope toggle and history row layout — 0.6.0 — 2026-12-01 (Asia/Tokyo)

The header now offers All / ここ (All / Here) as two buttons. Here explains the
current workspace paths in its tooltip. Folder labels use the native row's
inline title suffix with a 120px ellipsis limit; the native secondary line is
left unchanged. This addresses the overlapping rows seen in the user's All
history screenshot.

Saved conversations gain a separate sibling pin button, avoiding nested buttons
and preserving native row navigation. The adapter initializes and reads Codex's
native `OE` pin query and invokes its native `nH` save action, which delegates
to `pinnedThreads.set`. It retains native persistence/optimistic rollback rather
than introducing another pin store. Host membership is matched explicitly where
the query supplies it, with the native host resolver used otherwise. Unknown
remote host assignments disable writes. Busy state is shared by host/conversation
key, suppressing duplicate writes; failures appear inline and permit retry.

Pins are partitioned ahead of other loaded rows before scope filtering. The
native preview priority predicate includes pins, so active/unread prioritization
cannot move them below other chats. Native history search/order and actions are
retained; no additional historical conversations are fetched. Removing the
customization restores the UI while retaining native saved pins.

Validation includes unit checks for host identity, ordering/scope, duplicate
clicks, failed writes, toggle behavior and bounded labels; 0.5.1 upgrade and
interrupted-backup recovery checks; and the actual IDE-header rendering browser
harness with modeled native pin state/actions. The harness checks pin/unpin,
pin-before-unread ordering, no popup closure, native-action persistence, scope
switching, search, error/retry, long titles/folders, single-line row geometry and
absence of horizontal overflow. Host services and low-level row CSS are modeled;
live Codex save/restart persistence and its complete CSS remain interactive checks.

`node --test test/*.test.js`: **102 passed**, no failures or skips. The browser
harness passed at 800px and 380px requested viewport widths. A copy of the
installed 0.5.1 header and its backup under `.tmp/pins-0.6.0-installed-copy/`
passed upgrade, repeated Apply (unchanged), status and exact original restoration.
The installed header remained unchanged.

```powershell
node --test test/*.test.js
node scripts/verify-ide-directory-filter-browser.cjs 'C:/Program Files/Google/Chrome/Application/chrome.exe'
node scripts/verify-ide-directory-filter-browser.cjs 'C:/Program Files/Google/Chrome/Application/chrome.exe' '380,650'
```

## IDE directory filter correction — 0.5.1 — 2026-12-01 (Asia/Tokyo)

0.5.0 patched the desktop sidebar rather than the IDE header shown by the user.
Its applied status meant the asset had been patched; it did not establish that
the requested control appeared in the IDE. That implementation is now used only
to verify and restore existing 0.5.0 installations.

0.5.1 patches the reviewed `header-*.js` module. The selector is passed through
the real header's trailing slot, before its icon group. The native merged-list
hook is filtered before the three-row preview and the searchable history popover
consume it. Native count/search/row callbacks are retained. Folder labels receive
the same saved metadata used for filtering, including unloaded historical chats.

Verification:

- `node --test test/*.test.js`: **96 passed**, no failures or skips.
- The browser harness `scripts/verify-ide-directory-filter-browser.cjs` executes
  the actual reviewed header, preview, merge, history/search and memoized item
  rendering functions from the installed version. Imported host services, icons,
  low-level rows and CSS are modeled. It verifies a visible IDE selector,
  default directory scope, three-row preview, filtered View all count, real
  history open event, live scope changes, native search, folder/unknown labels,
  empty state, multi-root workspace changes and saved selection, without React
  errors. HTML/log/screenshot are under `.tmp/ide-directory-filter-browser/`.
- A copy of the installed full 0.5.0-patched main module, header and backup was
  migrated under `.tmp/directory-header-upgrade-copy/`. The old patch matched
  its frozen adapter exactly, Apply restored the main module and patched the IDE
  header, repeat Apply changed nothing, and Remove restored the exact header.
  The installed files were read only and remained unchanged.
- Migration tests reject unknown upstream/legacy edits before changing the
  header. Existing regression checks cover plain-text paste, CSS, file links,
  shared suspension and combined Apply/Remove/status handling.

The full live Codex WebView, real restart persistence and Remote-SSH still need
interactive confirmation. The filter covers data loaded by the IDE history
query; it does not fetch older history beyond that query or change desktop
sidebars. Wait for Apply completion before using its Reload Window button.

```powershell
node scripts/verify-ide-directory-filter-browser.cjs 'C:/Program Files/Google/Chrome/Application/chrome.exe'
```

## Directory filter preview — 0.5.0 — 2026-12-01 (Asia/Tokyo)

Adds `directoryFilter.enabled` (opt-in) and a This directory / All selector.
The default selection is This directory; selection persists in WebView storage
per set of workspace paths. A missing workspace falls back to All. All retains
the native rows and adds folder labels and full-path/host tooltips. The native
common thread-list input is filtered before its pagination and keyboard
navigation; inspected call sites include recent/project and pinned thread lists.

Evidence:

- `npm test`: **93 tests passed**, no failures or skips (82 existing + 11 new).
- New tests cover directory boundaries, Windows/UNC case normalization, POSIX
  case sensitivity, host isolation, multi-root/empty workspaces, unknown metadata,
  safe text labels, persistence, blocked storage, upstream changes, idempotent
  installation, exact restoration, corrupt backups, combined commands and Remove
  suspension alongside plain-text paste.
- The installed Codex `26.1111.21308` was inspected read-only. Its four reviewed
  functions matched the adapter's SHA-256 fingerprints; the transformed full
  module passed JavaScript parsing. On a copy under the repository's `.tmp/`,
  Apply/repeated Apply/Remove passed and restoration matched the exact original.
  The installed source remained unchanged.
- `scripts/verify-directory-filter-browser.cjs` passed in headless Chrome using
  real React 18.3.1 subscriptions/reconciliation. The harness covers default
  filtering, live switching across recent/pinned lists, safe folder/host labels,
  persistence across runtime recreation, native key-set authority, workspace
  changes, multi-root and empty-workspace behavior, with no React errors.

The browser harness models native host metadata and the list renderer. It does
not load the full Codex application. Live VS Code/Codex layout, WebView storage
across a real window restart, actual older-history pagination/search, and
Remote-SSH interaction remain unverified. Pagination uses metadata exposed by
the native list; separate worktrees are not mapped to parent repositories.
Mixed pinned non-thread items and separate search dialogs retain native behavior.

Reproduce the optional browser check with dependency caches and browser files
kept inside the repository:

```powershell
npm install --prefix .tmp/directory-browser --cache .cache/npm --no-audit --no-fund react@18.3.1 react-dom@18.3.1
node scripts/verify-directory-filter-browser.cjs 'C:/Program Files/Google/Chrome/Application/chrome.exe'
```

The script writes its HTML, result, browser log and profile under
`.tmp/directory-filter-browser/`. Neither the check nor packaging installs or
applies the change to the live Codex extension.

## Plain-text paste — 0.4.0 — 2026-11-20 (Asia/Tokyo)

Ctrl+Shift+V inserts plain text in the Codex composer.
`node --test test/*.test.js`: **82 tests passed** with no failures or skips.
Plain-text paste defaults to enabled in both the manifest and runtime fallback;
an integration test verifies application with the setting omitted.
New coverage includes shortcut scoping, IME and modifier exclusions, focus and
timeout handling, Unicode/newline normalization, image-only no-op, failed native
insertion fallback, idempotent patching, exact restoration, refusal over edits or
corrupt backups, unsafe module references, and shared Apply/Remove suspension.

The optional Chromium check uses a real ProseMirror EditorView with history.
It passed selection replacement, Japanese text, newlines and blank lines,
literal Markdown, removal of clipboard HTML, caret preservation, native input
events, editor history undo, and ordinary rich-text paste. The check models
VS Code's host forwarding, mocks the WebView clipboard API without changing the
OS clipboard, and delivers no native paste event for Ctrl+Shift+V. It verifies
that the key is stopped before host forwarding and text is still inserted.
It does not exercise real OS clipboard access or live VS Code keybinding routing.
It uses upstream ProseMirror packages, not the full Codex UI.
The user confirmed successful plain-text paste in local VS Code on 2026-11-20.
Remote-SSH interaction remains unverified.

To reproduce from PowerShell, keep dependency caches and browser data in the
repository:

```powershell
New-Item -ItemType Directory -Force .tmp | Out-Null
$env:npm_config_cache = Join-Path (Get-Location) '.cache/npm'
$env:TEMP = Join-Path (Get-Location) '.tmp'
$env:TMP = $env:TEMP
npm install --prefix .tmp/pm-browser --ignore-scripts --no-audit --no-fund --no-package-lock prosemirror-model prosemirror-state prosemirror-view prosemirror-history prosemirror-schema-basic
node scripts/verify-plain-text-paste-browser.cjs 'C:\Program Files\Google\Chrome\Application\chrome.exe'
```

The check leaves its HTML, isolated browser profile and log in an ignored
`.tmp-plain-paste-browser-*` directory in the repository.

A repository-local copy of the installed Codex **26.1111.21308 Windows x64**
WebView entry module was patched, parsed as a complete ES module using Acorn,
and restored byte-for-byte. The installed Codex files were read only.
Plain-text paste uses Chromium's `execCommand("insertText")` native editing;
future Chromium/Codex changes may require compatibility updates. Unsupported
composer selectors retain native behavior.

## Standard file-link management

Date: 2026-11-16 (Asia/Tokyo). Version: 0.3.0.

Approved behavior: links without line/column coordinates use VS Code's default
editor and reveal the file in Explorer, with no filename-extension allowlist.
Links with either coordinate retain the original text handler. Existing CSS and
file-manager behavior remain independent.

## Automated checks

Environment: Windows, Node.js v22.23.4, npm 10.9.9.

`npm test`: **71 tests passed**, no failures or skips, including extension exclusions and migration of earlier handlers.

Coverage includes:

- Application, no-write repeated application, and state after a new manager activation.
- Exclusive original backups, exact restoration, disable/re-enable, and retained backups.
- Legacy MP4 detection and migration; absent/mismatched originals refuse migration.
- Missing, duplicate, malformed and changed handlers; namespace/binding changes; modified markers.
- A structurally recognized equivalent upstream handler remains unchanged. This is a synthetic fixture, not evidence of an actual official release.
- Extensionless files, unusual extensions, MP4/uppercase extensions and Japanese/space-containing paths.
- Text selection with line and/or column coordinates; unchanged file-manager command.
- Viewer/reveal failure reporting and notification suppression.
- Unknown builds and external edits remain unchanged; corruption, locks and update races refuse writes.
- Startup/update event coalescing, concurrent requests, configuration changes and notification suppression across restarts.
- Real customizer activation with both file-link management and CSS Apply/Remove.
- Shared Apply/Remove reconcile both features without writing configuration; dedicated file-link commands and the opt-in notification are absent.
- Remove persists suspension across restart, settings and extension changes; only Apply resumes management.
- Disabled file-link settings restore JavaScript while CSS stays applied; autoApply=false makes both features read-only until Apply.
- Both features are attempted on partial failure, including a refused JavaScript restore or missing CSS entry point.
- Combined read-only diagnostics show both features and suspension; pending events cannot reapply after Remove.
- One combined reload notification; dismissal, unchanged removal and responses after disposal do not reload.
- Cross-window in-flight apply/Remove serialization with separate, stale mementos and shared filesystem state.
- Cross-process locking with a separate Node process, plus busy-lock timeout and invalid-state rejection.
- Full open() candidate search when the first workspace-prefixed relative path is missing, even if vscode.open would resolve without opening it.
- Directory rejection and unchanged coordinate-based text search.
- Rejection of catch bindings, destructured locals, enclosing classes/functions, function declarations and assignments that change dependency bindings.
- Owned v1 upgrade without rewriting its original backup, direct v1 restoration/reapplication, interrupted-upgrade retry/restoration, and refusal over edits/corruption.
- Owned v2 upgrade/restoration and interrupted-upgrade recovery.
- Extension exclusions with optional dots, case folding, Unicode/Windows paths, final-suffix matching, invalid values, and preserved coordinate/file-manager behavior.
- Exclusion changes read by the same loaded callback on subsequent clicks and no rewriting of the installed handler on configuration changes.
- Injected exclusion variables remain distinct from renamed handler dependencies.

## Read-only evidence from the existing installation

The legacy evidence was read from the Ubuntu VM's
`~/.codex/fixes/CODEX-MP4-LINK-01/`. Its manifest identifies Linux x64 Codex
26.1111.21308. The installed entry point's SHA-256 matches the saved manual patch.

| File | SHA-256 |
|---|---|
| Original entry point | `aa93a1b5aaa79746f3b583133355c659a0f059ff98d1956adf9da0e4afbcf817` |
| Legacy MP4-only entry point / installed entry point | `0229c556ae365ad0a83f708c53a308bb03cc756dfd7d434e89125eebbe9e7011` |
| Previous standard file-link entry point (v1) | `883f16053f2f9e2b71494728c07ac5777cb8055eb7f2694147c03d144a0d5f18` |
| Previous checked file-link entry point (v2) | `8767410eec5ec1f56c189225583f0ca3b5eff8d582492f99c4ee49c22fe04975` |
| Configurable-exclusion file-link entry point (v3) | `7bb4353010b77ce5ca8a7bb9958b260c39c36dc13447f149567b2341db1fd6cd` |

Both full bundles were copied into the repository's ignored `.tmp/` directory.
The committed test fixture retains only the real `open()` method and identifies
its source hash; the complete Codex bundles are not distributed in the VSIX.

Reproduce the full-bundle copy check with read-only input copies:

```sh
node scripts/verify-file-links-copy.cjs --original .tmp/codex-26.1111.21308.original.js --legacy .tmp/codex-26.1111.21308.patched.js --version 26.1111.21308
```

This script mutates only temporary copies under this repository. It verifies
application, syntax of the complete patched bundle, no-write repeat application,
new-manager state, byte-exact restoration, full-bundle v1/v2 upgrade and restoration,
verified legacy migration, and refusal
to restore over an external edit. The supplied input files remain unchanged.

## Update testing

The current handler reads `codexUiCustomizer.fileLinks.excludedExtensions` on each
coordinate-free click. It normalizes the optional leading dot and case, matches
the final filename suffix, and falls through to the existing text handler on a
match. Invalid list values are ignored. The machine-scoped setting defaults to
an empty array. Changing the list does not embed settings in the target bundle
or rewrite an already current handler.

V1 and v2 managed markers are recognized for verified migration to v3 using the
same original backup. `previousPatchedHash` recovery covers both previous
revisions when an upgrade is interrupted. The saved full-bundle v1/v2 hashes
above were reproduced before upgrading and restoring the copies.

**Simulated updates passed:** a test replaces the extension descriptor with a new
path/version and renamed namespace; the compatible copy is patched with a separate
backup. A subsequent unknown structure remains untouched. A separate test injects
an update during an operation and verifies that the final hash guard refuses it.

**Actual Codex update: not performed.** No claim is made that a real update has
been installed and followed successfully. Other Codex versions/platform builds
are not yet validated. Future compatibility requires continued review of Codex
internals; this remains a local workaround until official support.

## Packaging and dependencies

The release uses the existing `npm run package` / VSCE workflow. The package must
contain `customization-controller.js`, `customization-store.js`,
`file-link-controller.js`, `file-link-transform.js`, `file-links.js` and
the runtime Acorn dependency. Tests, scripts, caches and copied Codex bundles are
excluded. See the final packaging result below.

`npm audit --audit-level=high` completed successfully with **two moderate findings**
in the development packaging dependency chain (`@vscode/vsce` / `minimatch`),
and no high/critical findings. npm proposed a breaking packaging-tool downgrade;
it was not applied as part of this feature. Acorn is pinned to 8.15.0.

`npm audit --omit=dev`: **0 vulnerabilities** in runtime dependencies.

The version remains 0.3.0, including the unified Apply/Remove/Settings workflow.
The 0.3.0 VSIX is rebuilt from this source; its final archive details are recorded
below. This replaces the earlier generated package with the same version number.

The archive is rebuilt after this workflow change; package verification details
are recorded at the end of this document.

## Live verification and outstanding checks

File-link recovery records live under
`~/.codex/codex-ui-customizer/file-links/<version>-<target-path-hash>/`.
`manifest.json` identifies the target, pristine original hash, current patched
hash and any previous hash accepted during an interrupted upgrade. Originals are
stored in `<original-sha256>.original.js` and verified before restoration.

Cross-window control uses
`~/.codex/codex-ui-customizer/control/<extensions-directory-hash>/state.json`
and an exclusive `operation.lock`. The lock covers CSS and JavaScript together,
including the shared suspension read/write. Status inspection uses the lock and
may initialize control metadata. A busy lock is retried for up to 30 seconds.
If a crash leaves a stale lock, confirm no customization operation is running
before removing that lock and retrying. Invalid shared state or recovery evidence
is reported as an error.

The original MP4-only patch was reported as click-tested by the user before this
task. That does not verify the broader standard file-link implementation.

On 2026-11-16 the user reported that standard file-link opening worked in the
**Windows local VS Code** environment after fully restarting VS Code. The preceding
enable attempt had failed with an unregistered-setting error. Read-only inspection
confirmed the installed 0.3.0 manifest and VSIX both contained the setting, and the
failure log identified the extension host as `local`. The exact registration/cache
cause was not established; the successful restart does not prove a specific cause.
Individual media formats, Explorer selection and coordinate selection were not
separately reported as verified, so they remain outstanding live checks.

The corrected combined workflow and notification buttons are tested through real customizer
activation with a mocked VS Code host, but have not yet been click-tested in the
real Windows UI. The full-bundle copy check was rerun after the review fixes and
verified both the corrected handler and migration of the exact previously
generated v1 and v2 bundles. The exclusion setting is tested through mocked VS Code
configuration and command APIs. A real Codex update and Remote-SSH deployment remain unverified.

The agent has not changed installed extensions, VS Code settings or the running
window. The supplied repository-only write rule still prohibits those writes
without an explicit exception. The user's installation/enablement of 0.3.0 was
performed outside the agent's tool actions.

After installation on the same Remote-SSH extension host as Codex:

1. Reload every affected window to load the updated customizer 0.3.0; select fileLinks.enabled in Settings and run Apply. An owned v1/v2 handler is upgraded when enabled.
2. Confirm migration and reload-pending status; save work and select Reload Window in the notification. Dismissing it must not reload.
3. Click a chat MP4 link: verify playback and Explorer selection.
4. Click an image link: verify the viewer and Explorer selection. Check any additional formats supported by the installed viewers.
5. Click an ordinary code link with a line/column: verify the original selection.
6. Restart/reload and confirm applied status with no repeated notification or rewrite.
7. Run Remove and reload manually; confirm both customizations are removed while Settings values remain unchanged. Restart and verify suspension prevents reapplication.
8. Run Apply to resume; verify both selected features are restored. To keep CSS alone, turn fileLinks.enabled off in Settings and run Apply.
9. With the updated customizer loaded in two windows on the same extension host, verify that Remove leaves both target customizations restored after other queued automatic checks finish.
10. Set fileLinks.excludedExtensions to ["md", ".txt"], verify those links use the text handler, then edit the list and verify the next click follows the new setting without reloading.

Full operational acceptance remains pending the remaining checks and an actual Codex
update test. No automatic reload, remote install, or Marketplace publication was
performed.

## Final unified-workflow package

`npm run package` succeeded for `codex-ui-customizer-0.3.0.vsix`, with 26 entries
and a size of approximately 244.95 KB. Direct archive inspection verified matching
runtime sources and the array setting's empty default, machine scope and accepted
extension syntax. Tests, scripts and caches are excluded from the VSIX.

VSIX SHA-256:
`5af1d7be050c9aa0d119b2ebd66cc81b83fad2b2838e300c70e91aebc685142f`.
