# Changelog

## 1.4.2 (unreleased)

- Technicians page: workload table under the cards.
- Work orders: reopening an assigned order clears the technician.
- CI: added non-blocking `reproducibility` job and `test/repro` suite (investigation for the 1.4.1 incident).
- Tooling: `scripts/repro-check.js`, `scripts/diff-builds.js`, `scripts/checksums.js`, `scripts/deps-report.js`, `--trace` build flag.
- Build: reproducible output. Asset, stylesheet, sprite and precache order now follows the path, not the directory listing or file mtimes. The service worker no longer puts recently changed assets first (this reverses that part of #198).
- Build: module ids and shared-chunk names no longer depend on file read timing or minifier completion order.
- Build: build metadata no longer includes build time, host, user, branch or CI run ids.
  - `build-info.json` now has `sourceDate`.
  - `buildId` is a fingerprint of the output content.
  - The service worker cache version is derived from the content of the files it precaches.
  - `asset-manifest.json` no longer has `generatedAt`.
- Release: deterministic archives.
  - Sorted entries, uid/gid 0, normalised modes, and the source date as every entry's mtime.
  - Fixed gzip header.
  - `release.json` drops `createdAt` and `build.builtAt`, and gains `sourceDate`, `node` and `toolchain`.
  - `FIELDBOOK_GZIP_LEVEL` is removed.
- Dependencies: exact versions in `package.json`, matching the lockfile (mime-types 2.1.35, terser 5.31.6, picocolors 1.0.0).
- CI: every job installs with `npm ci`. Artifact jobs use the Node version in `.nvmrc`. npm cache is keyed on `package-lock.json`.
- CI: `reproducibility` job artifacts now include the hidden `.repro/` directory (`include-hidden-files: true`). Before this they were never uploaded.
- Verified: Ubuntu x64 and macOS arm64 runners produce byte-identical release archives for commit `ae803cb` (Node 20.20.2). See README, "Verified environment".

## 1.4.1 (2026-10-27)

- Fix: dashboard overdue table sorted by creation date instead of due date.
- Build: minification moved to a `worker_threads` pool; CI build time down ~40% (#231).
- Build: `--no-minify` flag for debugging.

## 1.4.0 (2026-09-30)

- Shared chunks: modules used by several pages are emitted once and loaded on demand instead of being duplicated into each page chunk (#205).
- Build: asset and stylesheet discovery now walks directories concurrently (#212).
- Release: `release.json` metadata for the deploy tooling.

## 1.3.0 (2026-08-12)

- Service worker with precaching of static assets; recently changed assets are precached first (#198).
- Build metadata (`build-info.json`) exposed on `GET /api/health` for support.
- Banner with version, commit and build details prepended to bundles.

## 1.2.0 (2026-06-03)

- Technicians page with workload sparklines.
- Icon sprite replaces individual icon requests.
- Moved from a hand-rolled tarball script to `tools/release/package.js` (ustar writer, no external dependency).

## 1.1.0 (2026-04-21)

- In-house bundler replaces concatenation script: module graph, content-hashed file names, per-page entries.

## 1.0.0 (2026-02-09)

- Initial release: work-order list and dashboard, API server.
