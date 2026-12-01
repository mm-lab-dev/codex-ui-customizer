# Release 0.5.0

Unpublished 0.5.x/0.6.x iterations are consolidated into **0.5.0**. Internal patch
revisions and previous-version recovery fixtures stay unchanged for local upgrades.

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
npm run package -- --out dist/codex-ui-customizer-0.5.0.vsix
```

Check package version, README image links, included assets, and exclusion of tests,
scripts, caches and previous VSIX files. Runtime dependency is `acorn`; the scoped
minimatch override fixes a build-tool advisory without shipping minimatch.

README previews can be regenerated with `scripts/render-readme-images.cjs`;
the script uses React 18.3.1 in `.tmp/directory-browser/node_modules` and Chromium.
The pictures use sample data and do not capture the user's conversations.

With the local cache/temp variables above set:

```powershell
npm install --prefix .tmp/directory-browser --no-audit --no-fund react@18.3.1 react-dom@18.3.1
node scripts/render-readme-images.cjs
```

## Before publishing

- Install the VSIX manually, run Apply, wait for completion, then reload. Verify
  all/cwd, pin persistence, the open-chat pin, paste, and optional file opening.
- Check the Remote-SSH host if publishing Remote-SSH compatibility claims.
- Commit and push source/README images to the configured repository so the image
  URLs rewritten by vsce are accessible. Publisher is `mm-lab`.
- A local unreleased 0.6.x install may require a forced/manual VSIX downgrade.

Publishing is a separate action: upload the VSIX to the Marketplace, or authenticate
the publisher and run `npm run publish`. Preparation does not publish, push or tag.
