# Fieldbook

Fieldbook is the dispatch team's work-order console. It has two parts:

- a small **Node.js API server** (`server/`) that serves work orders, technicians, sites and dashboard metrics from seed data, and serves the built web client;
- a **browser client** (`src/`) built by an in-house bundler (`tools/build/`) into content-hashed JavaScript chunks, a stylesheet, an icon sprite, a service worker and manifests.

Releases are `.tar.gz` archives of the built client, published with a `SHA256SUMS` file so that downstream deploy tooling and customers' mirrors can verify them.

> **Reproducibility status:** the causes of the 1.4.1 checksum mismatch have been fixed in 1.4.2 (unreleased).
>
> - **Same machine:** repeated builds and release archives from the same commit are byte-identical. This was verified locally with `npm run repro:check` and `npm run test:repro`.
> - **Ubuntu vs macOS:** confirmed in CI for commit `ae803cb`. Ubuntu x64 and macOS arm64 runners, both on Node 20.20.2, produced byte-identical release archives. This covers the tested environment only; see [Verified environment](#verified-environment).
>
> See [Reproducibility](#reproducibility) and the [incident notes](docs/incidents/2026-10-28-release-1.4.1-checksum-mismatch.md).

---

## Requirements

- macOS or Linux
- Node.js **18 or newer** (the version in `.nvmrc` is what the team uses day to day: `nvm use`)
- npm 9 or newer
- `git` (optional; used to record the commit and its commit time in build metadata)
- `tar` (optional; used by one packaging test)

There are no native dependencies and no external services.

## Quick start

```sh
npm ci            # install exactly what package-lock.json records
npm test          # unit tests: server, client modules, build tooling
npm run build     # build the client into dist/
npm start         # http://127.0.0.1:4100
```

Use `PORT=5000 npm start` to pick a different port. `npm run dev` builds without minification and starts the server.

To produce a release archive locally:

```sh
npm run release   # = npm run build && npm run package
ls release/       # fieldbook-<version>.tar.gz, SHA256SUMS, release.json
```

## Project layout

```
.
├── build.config.js          bundler configuration (entries, output, minifier)
├── config/default.json      server configuration
├── data/                    seed data (work orders, technicians, sites)
├── server/                  HTTP API + static file server (no framework)
│   ├── app.js               request handling, JSON body parsing, errors
│   ├── router.js            method + path router
│   ├── routes/              health, work-orders, technicians, metrics
│   ├── store/               in-memory work-order store and metrics
│   └── static.js            serves dist/ with cache headers
├── src/
│   ├── client/              browser code (CommonJS modules, bundled)
│   │   ├── app.js           shell bootstrap + hash router (entry: app)
│   │   ├── pages/           dashboard, work-orders, technicians (one entry each)
│   │   ├── components/      table, badges, sparkline, modal, filters, ...
│   │   ├── lib/             api client, store, router, formatting, dom helpers
│   │   └── vendor/          vendored third-party code (emitted as the vendor chunk)
│   ├── styles/              CSS, concatenated into one stylesheet
│   ├── assets/              icons (→ sprite) and images (→ hashed copies)
│   └── templates/           index.html template
├── tools/
│   ├── build/               the bundler (see docs/ARCHITECTURE.md)
│   └── release/             tar writer and release packager
├── scripts/                 CLI entry points and investigation helpers
├── test/
│   ├── server/              API and store tests
│   ├── client/              client module tests
│   ├── build/               bundler, packager and bundle smoke tests
│   └── repro/               reproducibility suite (see below)
├── docs/                    architecture, release process, incident notes
└── .github/workflows/       CI and release pipelines
```

## npm scripts

| Script | What it does |
| --- | --- |
| `npm start` | Start the API server (serves `dist/` if present) |
| `npm run dev` | Unminified build, then start the server |
| `npm run build` | Build the client into `dist/` (`node scripts/build.js --help` for options) |
| `npm run package` | Package `dist/` into `release/` |
| `npm run release` | `build` then `package` |
| `npm test` | Unit tests (`test/server`, `test/client`, `test/build`). This is what CI gates on |
| `npm run test:repro` | Reproducibility suite (`test/repro`) |
| `npm run test:all` | Both suites |
| `npm run checksums [dir]` | SHA-256 of every file under a directory (default `dist`), `sha256sum` format |
| `npm run repro:check` | Build (and optionally package) several times and compare checksums |
| `npm run diff:builds <a> <b>` | Compare two output directories file by file |
| `npm run deps:report` | Declared vs locked vs installed dependency versions |
| `npm run clean` | Remove `dist/`, `release/`, `.repro/`, `.build-trace/` |

Extra arguments go after `--`, for example `npm run build -- --no-minify`.

## Build pipeline

`npm run build` runs `scripts/build.js`, which calls `tools/build/index.js`. In order, it:

1. collects build metadata (`tools/build/build-info.js`);
2. scans `src/assets/`, hashes and copies images, and combines icons into `assets/icons.<hash>.svg`;
3. concatenates `src/styles/**/*.css`, rewriting `url()` references to hashed asset paths;
4. resolves the client module graph from the four entries in `build.config.js`;
5. splits modules into entry, `vendor` and `shared-N` chunks;
6. minifies modules with terser in a worker-thread pool;
7. writes chunks as `js/<name>.<hash>.js` and the runtime as `js/runtime.<hash>.js`;
8. renders `index.html`, `sw.js`, `asset-manifest.json` and `build-info.json`.

Output (`dist/`):

```
dist/
├── index.html
├── sw.js
├── asset-manifest.json
├── build-info.json
├── assets/icons.<hash>.svg
├── assets/images/*.<hash>.{png,svg}
├── css/styles.<hash>.css
└── js/{runtime,app,dashboard,work-orders,technicians,vendor,shared-N}.<hash>.js
```

Useful build flags:

```sh
node scripts/build.js --out /tmp/fb-a          # build somewhere else
node scripts/build.js --no-minify              # readable output
node scripts/build.js --workers 1              # single minifier worker
node scripts/build.js --trace .build-trace/a.json   # dump asset/style/module/chunk ordering
FIELDBOOK_BUILD_DEBUG=1 npm run build          # verbose per-file logging
SOURCE_DATE_EPOCH=1767225600 npm run build     # set the source date (default: commit time of HEAD)
```

`npm run package` (`tools/release/package.js`) writes:

- `release/fieldbook-<version>.tar.gz`: gzip'd ustar archive of `dist/` under `fieldbook-<version>/`
- `release/SHA256SUMS`: checksum of the archive (first line), then of every packaged file
- `release/release.json`: release metadata used by the deploy tooling

## CI/CD

| Workflow | Trigger | Jobs |
| --- | --- | --- |
| `.github/workflows/ci.yml` | push to `main` / `release/**`, pull requests, manual | `test` (Node 18.x and 20.x matrix) → `build` (build, package, upload `release/` as an artifact) and `reproducibility` (non-blocking, Ubuntu + macOS) |
| `.github/workflows/release.yml` | tag `v*`, manual | install, test, build, package, verify tag/version, publish a GitHub release with the archive, `SHA256SUMS` and `release.json` |

Jobs that produce artifacts use the Node.js version in `.nvmrc`. Every job installs dependencies with `npm ci`, and npm's download cache is keyed on `package-lock.json`.

The `reproducibility` job runs `npm run repro:check -- --runs 3 --package` and `npm run test:repro`, and uploads `.repro/` (all builds plus `report.json`) as an artifact. It is marked `continue-on-error` and does not block merges. It is still non-blocking. Ubuntu and macOS results matched for commit `ae803cb`, and making the job blocking is a separate decision. Each job compares only its own three builds. The Ubuntu vs macOS comparison is a manual step (see [Verify in CI](#verify-in-ci)).

## Reproducibility

Two builds of the same commit, with the same toolchain, should produce byte-identical `dist/` and `release/` contents. The 1.4.1 incident traced the differences to these causes, all fixed in 1.4.2:

| Area | Cause | Now |
| --- | --- | --- |
| Asset ordering | Directory listing order and file modification times decided asset, stylesheet, sprite and precache order | Sorted by path, using byte order rather than locale order |
| Module graph and chunks | Module ids and shared-chunk membership depended on the order files were read and the order worker threads finished | Ids are assigned in path order; chunks are grouped by the set of entries that use them |
| Build metadata | Build time, host, user, CI run ids, branch and a random build id were written into the output | `build-info.json` records the commit, the source date, and the Node and toolchain versions. The build id is a fingerprint of the output content, and the service worker cache version is derived from the content of the files it precaches |
| Dependencies and CI | Dependency version ranges, `npm install` in artifact jobs, and different Node versions per workflow | Exact versions, `npm ci` everywhere, Node from `.nvmrc` |
| Release archive | File modification times, local owner and permission bits, and the platform byte in the gzip header went into the archive | Fixed metadata (see [docs/RELEASE_PROCESS.md](docs/RELEASE_PROCESS.md#archive-metadata-policy)) |

What has been verified:

- **On one machine:** repeated build + package runs give identical `dist/`, archive, `SHA256SUMS` and `release.json`.
- **Across operating systems:** confirmed for commit `ae803cb` on GitHub-hosted Ubuntu and macOS runners. See below.
- **A CI artifact against a local build:** not verified.

### Verified environment

Commit `ae803cbc6112907d62b44084fecbdcc821077f42`, CI runs [45815485173](https://github.com/rajashekharrangappa/ci-cd-reliability-lab/actions/runs/45815485173) (push) and [45816013710](https://github.com/rajashekharrangappa/ci-cd-reliability-lab/actions/runs/45816013710) (manual), 2026-11-26:

| | Ubuntu | macOS |
| --- | --- | --- |
| Runner label | `ubuntu-latest` | `macos-latest` |
| Runner image / CPU | `ubuntu-26.04`, x64 | `macos-26-arm64`, arm64 |
| Node.js (from `.nvmrc` `20`) | v20.20.2 | v20.20.2 |
| Dependencies (`npm ci`) | terser 5.31.6, mime-types 2.1.35, picocolors 1.0.0 | same |

14 packaged builds were compared: in each run, 3 on Ubuntu, 3 on macOS and 1 in the `build` job. All 14 produced:

| File | SHA-256 |
| --- | --- |
| `fieldbook-1.4.2.tar.gz` | `538af27fd5d4e42477f177d641bfdcbb91030c30fcddd103a4cd48ce945d914c` |
| `SHA256SUMS` | `41f0de755175d14f796ffc538345111241adf0818d8e9bf2ea1db78784279485` |
| `release.json` | `757915a25b3faad06cf49df349a619f115014ad173455ae2d132369a4b4a89d5` |

The per-file checksums of all 24 `dist/` files were also identical between Ubuntu and macOS. The `build` job artifacts from the two runs are byte-identical.

The comparison used the checksums printed in the job logs and the `build` job artifacts. The `repro-<os>-<sha>` artifacts were not uploaded for these runs: `upload-artifact` skips the hidden `.repro/` directory by default. That is fixed in the next commit with `include-hidden-files: true`.

**Limitations:**

- **Commit:** checksums belong to one commit. The commit hash and source date are embedded in the build, so every commit has different checksums. Later commits need their own comparison.
- **Environments:** only the two runner images above were tested. Windows, other Linux distributions and Intel macOS were not.
- **Node version:** only Node 20.20.2 was tested. `.nvmrc` pins only the major version, and `build-info.json` records the exact Node version. A runner that resolves a different 20.x release produces a different archive.
- **Local builds:** these do not match CI unless built from a clean checkout of the same commit with the same Node version. Builds with a different Node version, without git, or from a modified working tree record different metadata.
- **Release workflow:** `release.yml` has not been run. Equality between CI and Release workflow archives has not been verified.
- **Node 18:** it runs only the unit tests. Artifacts are built with the `.nvmrc` version only.

A local build does not match a CI build of the same commit unless it is built from a clean clone of that commit with the Node version in `.nvmrc`. `build-info.json` records the commit, its date and the Node version, and those are part of the archive.

The tools below check reproducibility and help find regressions.

### Check locally

```sh
npm ci
npm run repro:check                       # two builds of dist/, per-file SHA-256 table
npm run repro:check -- --runs 5 --package # five builds, each also packaged
npm run repro:check -- --no-minify        # same, with readable output
npm run repro:check -- --delay 2000       # wait between runs
```

`repro:check` exits non-zero when any file differs. Each run is kept in `.repro/run-<n>/` and a machine-readable report is written to `.repro/report.json`.

By hand:

```sh
node scripts/build.js --out .repro/a && node scripts/build.js --out .repro/b
node scripts/checksums.js .repro/a > a.sha256
node scripts/checksums.js .repro/b > b.sha256
diff a.sha256 b.sha256

shasum -a 256 release/*.tar.gz            # or: sha256sum on Linux
```

### Compare two outputs

```sh
node scripts/diff-builds.js .repro/run-1/dist .repro/run-2/dist
node scripts/diff-builds.js .repro/run-1/dist .repro/run-2/dist --strip-hashes   # pair js/app.<hash>.js with js/app.<hash'>.js
node scripts/diff-builds.js .repro/run-1/dist .repro/run-2/dist --strip-hashes --context 120
```

JSON files are compared key by key. Text files show the first differing region on each side. Inspecting the archive itself:

```sh
tar -tvzf release/fieldbook-*.tar.gz      # entry order, owners, modes, mtimes
gzip -l release/fieldbook-*.tar.gz
xxd release/fieldbook-*.tar.gz | head -1   # gzip header
```

### Trace ordering and naming

```sh
node scripts/build.js --out .repro/a --trace .build-trace/a.json
node scripts/build.js --out .repro/b --trace .build-trace/b.json
diff <(jq .assets .build-trace/a.json) <(jq .assets .build-trace/b.json)
diff <(jq '.modules' .build-trace/a.json) <(jq '.modules' .build-trace/b.json)
diff <(jq '.chunks | map({name, modules})' .build-trace/a.json) <(jq '.chunks | map({name, modules})' .build-trace/b.json)
```

The trace records: asset discovery order, stylesheet order, module ids and the entries that use each module, minifier completion order, and the modules in each chunk. `FIELDBOOK_BUILD_DEBUG=1` logs the same information while building. (`jq` is optional; the trace is plain JSON.)

### Dependencies and toolchain

```sh
npm run deps:report                 # declared spec / lockfile version / installed version
npm run deps:report -- --registry   # also: newest version each spec accepts today (network)
npm ls --all
cat dist/build-info.json            # toolchain versions recorded by the build
```

### Reproducibility test suite

`npm run test:repro` runs `test/repro/`, a set of checks written during the investigation. All of them pass locally. In CI the suite runs in the non-blocking `reproducibility` job, not in the gating `npm test`. Each test file covers one area: consecutive builds, build metadata, asset ordering, chunk naming, release archives and dependencies. To run a single file:

```sh
node --test test/repro/chunk-naming.test.js
```

### Verify in CI

- **Same OS, two runs:** run the **CI** workflow manually (`workflow_dispatch`) twice on the same commit, download the two `fieldbook-release-<sha>` artifacts and compare their `SHA256SUMS`. Start the second run only after the first has finished, because CI cancels an in-progress run when a new one starts on the same branch.
- **Ubuntu vs macOS:** download the `repro-ubuntu-latest-<sha>` and `repro-macos-latest-<sha>` artifacts from one run (`gh run download <run-id> -n repro-<os>-<sha>`), compare `run-1/release/SHA256SUMS`, and run `node scripts/diff-builds.js` on the two `run-1/dist` directories. The `Checksums of last run` step in each job also prints the release checksums. If they differ, check `build.node` in each `release.json` first. `.nvmrc` pins only the major version, so the runners may use different Node 20.x patch releases.
- **CI vs Release:** compare a `build` job artifact with the archive from a Release workflow run for the same commit.

## Running the server

The server needs no build to answer API calls. Without `dist/`, only the UI routes return 404.

| Method & path | Description |
| --- | --- |
| `GET /api/health` | Service status, plus the client build identity from `dist/build-info.json` |
| `GET /api/work-orders` | Query: `status`, `priority`, `technician`, `site`, `q`, `sort` (`dueAt`, `createdAt`, `priority`), `page`, `pageSize` |
| `GET /api/work-orders/:id` | One work order |
| `POST /api/work-orders` | Create (`title`, `siteId`, `dueAt`, optional `category`, `priority`, `estimateHours`, `notes`) |
| `PATCH /api/work-orders/:id` | Status transition and/or technician assignment |
| `GET /api/technicians`, `GET /api/technicians/:id` | Technicians with workload |
| `GET /api/sites` | Sites |
| `GET /api/metrics/summary` | Dashboard metrics |

Data is in memory and resets on restart.
