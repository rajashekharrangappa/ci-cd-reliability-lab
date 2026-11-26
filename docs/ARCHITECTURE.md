# Architecture

## Runtime

```
browser ──► GET /                      server/static.js  ──► dist/index.html
        ──► GET /js/*.js, /css, /assets                   ──► dist/** (immutable cache for hashed names)
        ──► /api/*                     server/router.js  ──► server/routes/* ──► WorkOrderStore (in memory)
```

The server is plain `node:http`; `mime-types` is its only runtime dependency. Seed data in `data/` is loaded into `WorkOrderStore` at start-up.

### Client loading

`index.html` loads only `js/runtime.<hash>.js` (and `preload` hints for the app's chunks). The runtime:

1. holds a **chunk map** (`{ name: { file, entry?, deps? } }`) and an **asset map** (logical asset name → hashed path), both injected at build time;
2. loads the `app` entry and its dependency chunks, then executes the app entry module;
3. exposes `window.__fb.load(<entry>)`, which the client router uses to fetch page chunks on navigation.

Each chunk file calls `__fb.define(name, { <moduleId>: factory, ... }, entryModuleId?)`. Modules run lazily on first `require(id)`, so chunks can arrive in any order.

## Build (`tools/build/`)

| Module | Responsibility |
| --- | --- |
| `index.js` | Orchestrates the build; returns outputs, chunk file names and an optional trace |
| `build-info.js` | Deterministic build provenance: name, version, commit, dirty flag, source date, Node and toolchain versions |
| `banner.js` | Licence/identification banner prepended to JS and CSS |
| `fs-walk.js` | Concurrent recursive directory walk used by assets, styles and packaging; results sorted by path |
| `asset-scanner.js` | Discovers, hashes and orders assets; service worker precache order |
| `sprite.js` | Combines `src/assets/icons/*.svg` into one `<symbol>` sprite |
| `css.js` | Orders stylesheets by cascade layer, rewrites `url()`, minifies |
| `module-graph.js` | Parses `require()` calls, resolves modules, assigns numeric ids, records `usedBy` |
| `chunker.js` | Groups modules into entry, `vendor` and `shared-N` chunks |
| `minify-pool.js`, `minify-worker.js` | terser in `worker_threads` |
| `bundle.js` | Renders a chunk file from compiled module code |
| `hash.js` | SHA-256 helpers and `name.<hash>.ext` naming |
| `html.js` | `index.html` template rendering |
| `templates/runtime.js`, `templates/sw.js` | Runtime loader and service worker templates |

### Chunking rules

- Each entry in `build.config.js` gets a chunk containing the entry module and modules only it uses.
- Everything under `src/client/vendor/` goes into `vendor`.
- A module used by more than one entry goes into a `shared-N` chunk. There is one shared chunk per combination of entries that share modules.
- An entry chunk's `deps` list the `vendor` and `shared-N` chunks the runtime must load first.

### Content hashing

Published file names include the first 10 hex characters of the SHA-256 of the emitted file (`hashLength` in `build.config.js`). Hashed files are served with `Cache-Control: immutable`. `index.html` and `sw.js` are served `no-cache`.

### Determinism rules

Output depends only on the source tree, the commit and the toolchain. It never depends on when, where or by whom the build ran.

- **Ordering:** files are sorted by path, comparing bytes rather than using the locale. This covers assets, stylesheets (inside each cascade layer), sprite symbols and packaging. Module ids are assigned in path order once the graph is complete. Shared chunks are grouped by the set of entries that use them, and numbered in key order. Minifier results are collected by module id, not by the order workers finish.
- **Metadata:** `build-info.json` holds `name`, `version`, `commit`, `dirty`, `sourceDate` (`SOURCE_DATE_EPOCH`, else HEAD's commit time, else `null`), `node` and `toolchain`.
  - `buildId` is a fingerprint of all content-hashed outputs.
  - The service worker cache version is a digest of the files it precaches.
  - Banners contain name, version and short commit only.
  - `build()` still returns the time and duration of each run, for logs and `--trace`, but they are never written to `dist/`.

## Release (`tools/release/`)

`package.js` walks `dist/`, writes a ustar archive (`tar.js`, no external tar dependency) rooted at `fieldbook-<version>/`, gzips it with `zlib`, and writes `SHA256SUMS` and `release.json`.

Archive metadata follows a fixed policy so the archive depends only on file contents and build provenance. See [RELEASE_PROCESS.md](RELEASE_PROCESS.md#archive-metadata-policy).

## Tests

| Suite | Location | Runs in CI | Notes |
| --- | --- | --- | --- |
| unit | `test/server`, `test/client`, `test/build` | yes, gating | includes a smoke test that runs the built bundles in a `vm` context |
| reproducibility | `test/repro` | yes, non-blocking (Ubuntu and macOS) | passes locally and on both CI runners. Ubuntu and macOS artifacts matched for commit `ae803cb` (see README, "Verified environment") |

`scripts/run-tests.js` expands suites into explicit file lists for `node --test`. It does this so that Node 18, 20 and 22+ all behave the same way.
