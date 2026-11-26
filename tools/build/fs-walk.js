'use strict';

const fsp = require('fs/promises');
const path = require('path');

const DEFAULT_IGNORE = new Set(['.DS_Store', 'Thumbs.db', '.gitkeep']);

function toPosix(p) {
  return p.split(path.sep).join('/');
}

/**
 * Locale-independent ordering for relative paths: plain UTF-16 code unit
 * comparison. (String#localeCompare depends on the ICU build and the
 * process locale, which differ between developer machines and CI runners.)
 */
function comparePaths(a, b) {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

/**
 * Recursively collects regular files below `root`.
 *
 * Sub-directories are visited concurrently, which cut asset scanning time
 * roughly in half on CI runners (#212). Results are returned sorted by
 * `rel` so callers never observe readdir or stat completion order.
 *
 * Each record carries the stat fields the build and the release packager
 * need, so callers do not stat the same file twice.
 */
async function walk(root, options = {}) {
  const { include, ignore = DEFAULT_IGNORE } = options;
  const files = [];

  async function visit(dir) {
    const entries = await fsp.readdir(dir, { withFileTypes: true });
    await Promise.all(
      entries.map(async (entry) => {
        if (ignore.has(entry.name)) return;
        const abs = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          await visit(abs);
          return;
        }
        if (!entry.isFile()) return;
        const rel = toPosix(path.relative(root, abs));
        if (include && !include(rel)) return;
        const stat = await fsp.stat(abs);
        files.push({
          abs,
          rel,
          size: stat.size,
          mode: stat.mode,
          uid: stat.uid,
          gid: stat.gid,
          mtimeMs: stat.mtimeMs,
        });
      })
    );
  }

  await visit(root);
  return files.sort((a, b) => comparePaths(a.rel, b.rel));
}

module.exports = { walk, toPosix, comparePaths };
