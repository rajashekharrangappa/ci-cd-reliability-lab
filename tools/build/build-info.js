'use strict';

const path = require('path');
const { execFileSync } = require('child_process');

function git(args, cwd) {
  try {
    return execFileSync('git', args, { cwd, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  } catch {
    return null;
  }
}

function installedVersion(name, rootDir) {
  try {
    const pkgPath = require.resolve(`${name}/package.json`, { paths: [rootDir] });
    return require(pkgPath).version;
  } catch {
    return null;
  }
}

/**
 * Source date for the build: SOURCE_DATE_EPOCH (https://reproducible-builds.org/specs/source-date-epoch/)
 * when set, otherwise the commit timestamp of HEAD, otherwise null. Never the
 * wall clock: it identifies the source revision, not the moment of building.
 */
function sourceDate(rootDir) {
  const fromEnv = process.env.SOURCE_DATE_EPOCH;
  const seconds = fromEnv !== undefined && /^\d+$/.test(fromEnv.trim())
    ? Number(fromEnv.trim())
    : Number(git(['log', '-1', '--format=%ct'], rootDir));
  return Number.isFinite(seconds) && seconds > 0 ? new Date(seconds * 1000).toISOString() : null;
}

/**
 * Deterministic provenance for this build. It is written to
 * dist/build-info.json, surfaced by GET /api/health, and partly stamped into
 * bundle banners so support can tell which build a customer is running.
 *
 * Every field is a function of the source tree and the toolchain only.
 * Values that describe a particular invocation (wall-clock time, host,
 * account, CI run, checked-out ref name) are deliberately not collected.
 * `buildId` is filled in by the build from the content of its outputs.
 */
function collectBuildInfo({ rootDir, pkg }) {
  const commit = git(['rev-parse', 'HEAD'], rootDir) || process.env.GITHUB_SHA || 'unknown';
  const status = git(['status', '--porcelain'], rootDir);

  return {
    name: pkg.name,
    version: pkg.version,
    buildId: null,
    commit,
    dirty: status === null ? null : status.length > 0,
    sourceDate: sourceDate(rootDir),
    node: process.version,
    toolchain: {
      terser: installedVersion('terser', rootDir),
      'mime-types': installedVersion('mime-types', rootDir),
      picocolors: installedVersion('picocolors', rootDir),
    },
  };
}

module.exports = { collectBuildInfo, installedVersion, git, sourceDate, root: path.resolve(__dirname, '../..') };
