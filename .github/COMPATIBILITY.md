# Upstream Codex compatibility checks

`codex-compatibility.yml` checks the official `openai.chatgpt` extension from
Visual Studio Marketplace. It runs daily at 22:23 UTC (07:23 JST), on relevant
pushes/PRs, and manually through **Actions → Codex compatibility → Run workflow**.
Scheduled runs use the default branch and can be delayed by GitHub.

The default version is the newest **stable** release, excluding Marketplace
pre-releases. A manual numeric version can select a specific release, including
a pre-release. If the newest version is missing a requested platform, the job
fails rather than testing an older version silently.

The matrix inspects `win32-x64`, `linux-x64`, and `darwin-arm64` VSIX packages on
Ubuntu. This complements the existing Windows/Linux/macOS unit-test matrix;
it does not run the downloaded extension, native Codex binaries, or VS Code UI.

## Checks

- Validate publisher, extension name, version, and VSIX target platform.
- Extract only inspection files into a new directory under
  `.tmp/codex-compatibility/<target>/`; reject traversal, duplicate selected
  entries, symlinks, and oversized archives.
- Run the Customizer's actual Apply/Remove controller on the isolated files.
  Check CSS discovery, file-link transformation, plain-text paste, directory
  filtering, pins, and startup chat separately. Exercise all seven nonempty
  combinations of filtering, pins, and startup chat (63 checks in total).
- Parse generated header/paste code and resolve the generated native imports.
  Repeat Apply to verify idempotence, then compare every inspected file's hash
  after Remove against its original hash.

No installed extensions, settings, or history are modified. All scratch data,
locks, backups, downloads, and npm caches stay inside the checkout. The checker
only executes this repository's Customizer code. Downloaded JavaScript is parsed
as data, never evaluated or imported.

## Caching and results

The workflow caches VSIXs by resolved release metadata (version, platform, asset
URL and update timestamp). Every downloaded/restored VSIX is SHA-256 hashed.
Successful checks are cached by VSIX hash and a fingerprint of the checker,
the runtime files under `src/`, package metadata and lockfile. A changed package or checker
requires a new check. Failures are never reused as successful results; temporary
Marketplace failures are reported separately as `infrastructure-error`.

Use the manual **force** input to run the checks again even if that exact input
already passed. The summary explicitly identifies reused successes and their
original check time. PRs may restore caches but do not save them.

Latest-stable runs also keep a per-platform successful baseline. A failed run
leaves this baseline in place. The summary shows the previous version, the
detected WebView layout and entry count, changes in check results, and the first
failure. A job that stops before feature checks reports the failed phase.
Explicit version checks leave the latest-stable baseline alone. A missing or
evicted baseline is reported as unavailable.

Failures fail the job and use normal GitHub Actions notification settings.
The workflow creates no issues, PRs, commits, tags, or releases and needs only
`contents: read` permission.

Each matrix job publishes a summary and retains these artifacts for 14 days:

- `report.json` and `summary.md`: selected version, VSIX/checker fingerprints,
  per-feature/mode results, errors, and cache reuse. The JSON fields
  `comparison` and `firstFailure` contain the same triage information.
- `customizer.log`: Apply/Remove diagnostics.
- On incompatibility, `structure.json`: module imports/exports and function
  hashes, plus the relevant original history-header source for investigation.

VSIXs, native executables, and full extracted extension trees are not uploaded.
Downloaded-package structure checks do not establish live UI behavior, session
restoration, or actual Remote-SSH operation. Keep those smoke tests separate.

### Future draft PRs

An AI-assisted follow-up can start from an `incompatible` report with a failed
feature check. Extraction and download failures go to checker triage. Treat
upstream code and reports as untrusted input. Run candidate edits in a separate
checkout, verify the affected features and exact Remove restoration, then attach
the reports to a draft PR for review. Keep PR write access separate from the
compatibility workflow and leave merging and publishing to the maintainer.

## Local use

The extension entry point is `src/extension.js`. Loading layouts live in
`src/webview/`, shared structure checks in `src/compatibility/`, and Apply,
Remove, and lock handling in `src/customization/`. Each feature has a directory
under `src/features/`. History keeps its reviewed layouts in `adapters/` and
its reusable behavior in `runtime/`.

Use Node.js 22 and install dev dependencies with `npm ci --ignore-scripts`.
For example:

```sh
npm run check:codex -- --target linux-x64
npm run check:codex -- --target win32-x64 --version 26.1123.91003 --force
```

An all-in-one local run fetches the VSIX anew, then may reuse the successful
check if its hash and checker fingerprint match. The workflow separates
`resolve`, `download`, and `check` phases so Actions can cache the download too.
Each new check gets a separate `inspection-*` directory; local inspection
directories remain available for debugging and can be removed after review.

The implementation follows the Marketplace extension-query protocol used by
[VS Code](https://github.com/microsoft/vscode/blob/main/src/vs/platform/extensionManagement/common/extensionGalleryService.ts).
See GitHub's documentation for
[scheduled workflows](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule)
and [dependency caching](https://docs.github.com/en/actions/using-workflows/caching-dependencies-to-speed-up-workflows).

## Local verification (2026-12-02)

- Downloaded the actual stable Codex **26.1123.91003** VSIX for all three target
  platforms. Each passed all 21 checks (three modes × seven checks).
- Repeated the Linux check with the final checker and confirmed that an unchanged
  successful result was reused on the next run.
- All **171** repository tests passed; `npm audit` reported zero vulnerabilities.
  `actionlint` accepted the workflow definition.
- Hosted execution remains pending until this workflow is pushed to GitHub.
