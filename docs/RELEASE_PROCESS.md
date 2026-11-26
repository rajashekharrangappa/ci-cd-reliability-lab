# Release process

_Last reviewed: 2026-09 (before the 1.4.1 incident)._

1. Merge to `main`. CI runs `test`, then `build`, which uploads `fieldbook-release-<sha>` as a workflow artifact.
2. Bump `version` in `package.json` (and `package-lock.json`) on a `release/x.y` branch and update `CHANGELOG.md`.
3. Tag the release commit: `git tag v1.4.2 && git push origin v1.4.2`.
4. The **Release** workflow checks out the tag, installs dependencies, runs the unit tests, builds and packages. Then it publishes a GitHub release with:
   - `fieldbook-<version>.tar.gz`
   - `SHA256SUMS`
   - `release.json`
5. The deploy tooling (owned by Platform) downloads the GitHub release, verifies the archive against `SHA256SUMS`, and syncs it to the CDN origin and the customer mirror bucket.
6. Customers running self-hosted mirrors verify downloads against the published `SHA256SUMS`.

## Rebuilding an old release

Run the **Release** workflow manually (`workflow_dispatch`) with `ref` set to the tag. Manual runs upload the result as a workflow artifact instead of publishing.

> Rebuilds are expected to be identical to the published release. 1.4.1 was not reproducible; the causes are fixed in 1.4.2. Same-machine rebuilds are verified identical. Ubuntu x64 and macOS arm64 CI runners (Node 20.20.2) produced identical archives for commit `ae803cb`; see the README section "Verified environment" for scope and limitations. The Release workflow itself has not yet been compared with CI. See `docs/incidents/2026-10-28-release-1.4.1-checksum-mismatch.md`.

## Archive metadata policy

`npm run package` (`tools/release/package.js`) builds the archive only from the contents of `dist/` and its `build-info.json`. Nothing from the machine doing the packaging goes into it. Packaging the same `dist/` again gives a byte-identical archive, even as a different user, under a different umask, or after file modification times change. All of that was verified on one machine. For commit `ae803cb`, archives (including gzip output) were also byte-identical between Ubuntu x64 and macOS arm64 GitHub-hosted runners on Node 20.20.2. Other Node versions, zlib builds and platforms have not been tested.

| Field | Value |
| --- | --- |
| Entries | Regular files only, in archive-path order (byte order, not locale) |
| Owner / group | uid 0, gid 0, empty user and group names |
| Mode | `0644`, or `0755` if the file has any execute bit |
| Modification time | The same for every entry: `sourceDate` from `dist/build-info.json`. If that is missing, `SOURCE_DATE_EPOCH`. If that is unset too, 1980-01-01T00:00:00Z |
| gzip | Level 9, header mtime 0, no file name, OS byte 3 (Unix) |

- `SHA256SUMS` has the archive on the first line, then every packaged file in archive order.
- `release.json` holds the release name, version, archive name, size, file count and SHA-256, plus the build's `buildId`, `commit`, `dirty`, `sourceDate`, Node version and toolchain versions. It has no packaging or build time.

To check a release, rebuild the tag with the Node version in `.nvmrc` (`npm ci && npm run release`) and compare `SHA256SUMS`.

## Hotfix checklist

- [ ] Version bumped in `package.json` and lockfile
- [ ] `npm ci && npm test` green locally
- [ ] `npm run release` produces an archive that starts and serves `/api/health`
- [ ] Tag pushed; Release workflow green
- [ ] Platform notified in #dispatch-releases with the archive SHA-256
