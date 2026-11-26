'use strict';

const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const zlib = require('zlib');
const { walk, comparePaths } = require('../build/fs-walk');
const { sha256 } = require('../build/hash');
const { createTar } = require('./tar');

const ROOT = path.resolve(__dirname, '../..');

/*
 * Archive metadata policy
 * -----------------------
 * The archive must be a function of the packaged file contents and of
 * deterministic build provenance only, so that anyone holding the same dist/
 * (a CI artifact, a rebuild of the tag, a copy on another machine) produces a
 * byte-identical archive. Nothing is taken from the packaging machine or from
 * filesystem metadata other than the executable bit.
 *
 *   entry order   regular files only, sorted by archive path using code-unit
 *                 comparison (locale independent)
 *   owner/group   uid 0, gid 0, empty uname/gname (numeric owner, as with
 *                 `tar --owner=0 --group=0 --numeric-owner`); extraction as a
 *                 normal user yields files owned by that user
 *   mode          0644, or 0755 when the source file has any execute bit;
 *                 setuid/setgid/sticky and group/other write are never kept
 *   mtime         the build's source date (dist/build-info.json `sourceDate`,
 *                 itself SOURCE_DATE_EPOCH or the commit time), else
 *                 SOURCE_DATE_EPOCH, else 1980-01-01T00:00:00Z; the same value
 *                 for every entry, never the file's own mtime
 *   gzip          fixed level 9, header mtime 0, no file name, OS byte 3
 *                 (Unix) regardless of the platform zlib was built for
 *
 * SHA256SUMS lists the archive first, then every packaged file in archive
 * order. release.json carries only deterministic provenance (no wall-clock
 * time).
 */
const FALLBACK_MTIME = 315532800; // 1980-01-01T00:00:00Z
const GZIP_LEVEL = 9;
const GZIP_OS_UNIX = 3;

function readBuildInfo(distDir) {
  try {
    return JSON.parse(fs.readFileSync(path.join(distDir, 'build-info.json'), 'utf8'));
  } catch {
    return null;
  }
}

/** Seconds since the epoch used for every entry's mtime (see policy above). */
function archiveMtime(buildInfo, env = process.env) {
  const fromBuild = buildInfo && buildInfo.sourceDate ? Date.parse(buildInfo.sourceDate) : NaN;
  if (Number.isFinite(fromBuild) && fromBuild >= 0) return Math.floor(fromBuild / 1000);
  const epoch = env.SOURCE_DATE_EPOCH;
  if (epoch && /^\d+$/.test(epoch)) return Number(epoch);
  return FALLBACK_MTIME;
}

function normalizeMode(mode) {
  return mode & 0o111 ? 0o755 : 0o644;
}

/**
 * gzip with a platform-independent header. zlib leaves MTIME at 0 and writes
 * no file name, but it stamps the OS byte with the platform it was compiled
 * for (e.g. 3 on Linux, 19 on macOS), so the same tar would otherwise
 * compress to different bytes on different runners.
 */
function gzipDeterministic(data) {
  const out = zlib.gzipSync(data, { level: GZIP_LEVEL });
  out.writeUInt32LE(0, 4); // MTIME
  out[9] = GZIP_OS_UNIX; // OS
  return out;
}

/**
 * Packages a built dist/ directory into a release archive:
 *
 *   release/<name>-<version>.tar.gz   gzip'd ustar of dist/, rooted at <name>-<version>/
 *   release/SHA256SUMS                checksums of the archive and of every packaged file
 *   release/release.json              release metadata consumed by the deploy tooling
 */
async function packageRelease(options = {}) {
  const rootDir = path.resolve(options.rootDir || ROOT);
  const distDir = path.resolve(rootDir, options.distDir || 'dist');
  const outDir = path.resolve(rootDir, options.outDir || 'release');
  const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
  const base = `${pkg.name}-${pkg.version}`;

  if (!fs.existsSync(path.join(distDir, 'index.html'))) {
    throw new Error(`${path.relative(rootDir, distDir)}/index.html not found; run "npm run build" first`);
  }

  const buildInfo = readBuildInfo(distDir);
  const mtime = archiveMtime(buildInfo);

  const files = await walk(distDir);
  const entries = [];
  for (const file of files) {
    entries.push({
      name: `${base}/${file.rel}`,
      rel: file.rel,
      content: await fsp.readFile(file.abs),
      mode: normalizeMode(file.mode),
      uid: 0,
      gid: 0,
      uname: '',
      gname: '',
      mtime,
    });
  }
  entries.sort((a, b) => comparePaths(a.name, b.name));

  const archive = gzipDeterministic(createTar(entries));
  const archiveName = `${base}.tar.gz`;

  await fsp.mkdir(outDir, { recursive: true });
  await fsp.writeFile(path.join(outDir, archiveName), archive);

  const archiveSha = sha256(archive);
  const sums = [`${archiveSha}  ${archiveName}`, ...entries.map((e) => `${sha256(e.content)}  ${e.name}`)];
  await fsp.writeFile(path.join(outDir, 'SHA256SUMS'), sums.join('\n') + '\n');

  const release = {
    name: pkg.name,
    version: pkg.version,
    archive: archiveName,
    sha256: archiveSha,
    size: archive.length,
    files: entries.length,
    build: buildInfo
      ? {
          buildId: buildInfo.buildId,
          commit: buildInfo.commit,
          dirty: buildInfo.dirty,
          sourceDate: buildInfo.sourceDate,
          node: buildInfo.node,
          toolchain: buildInfo.toolchain,
        }
      : null,
  };
  await fsp.writeFile(path.join(outDir, 'release.json'), JSON.stringify(release, null, 2) + '\n');

  return { outDir, archive: path.join(outDir, archiveName), sha256: archiveSha, entries: entries.length, release };
}

module.exports = { packageRelease, archiveMtime, normalizeMode, gzipDeterministic };
