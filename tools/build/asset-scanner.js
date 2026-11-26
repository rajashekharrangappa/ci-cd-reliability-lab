'use strict';

const fsp = require('fs/promises');
const path = require('path');
const { walk, comparePaths } = require('./fs-walk');
const { contentHash, hashedName } = require('./hash');

// Icons are processed first because they feed the sprite, then raster
// images, then anything else (fonts, documents).
const TYPE_RANK = { '.svg': 1, '.png': 2, '.jpg': 2, '.jpeg': 2, '.webp': 2, '.gif': 2, '.ico': 3 };

function classify(rel) {
  if (rel.startsWith('icons/') && rel.endsWith('.svg')) return 'icon';
  if (rel.startsWith('images/')) return 'image';
  return 'file';
}

function rank(asset) {
  return TYPE_RANK[asset.ext] || 9;
}

/** Sorts in place by type rank, then by relative path. */
function sortAssets(assets) {
  return assets.sort((a, b) => rank(a) - rank(b) || comparePaths(a.rel, b.rel));
}

/**
 * Discovers every file under the assets directory, reads it, and computes
 * its content hash and published path. Reads run concurrently; results are
 * collected by index, so read completion order does not affect the result.
 */
async function scanAssets(assetsDir, { hashLength = 10 } = {}) {
  const files = await walk(assetsDir);

  const assets = await Promise.all(
    files.map(async (file) => {
      const content = await fsp.readFile(file.abs);
      const ext = path.extname(file.rel).toLowerCase();
      const hash = contentHash(content, hashLength);
      return {
        rel: file.rel,
        abs: file.abs,
        ext,
        kind: classify(file.rel),
        size: content.length,
        mtimeMs: file.mtimeMs,
        hash,
        content,
        outRel: `assets/${hashedName(file.rel, hash)}`,
      };
    })
  );

  return sortAssets(assets);
}

/**
 * Order in which the service worker precaches static assets (#198):
 * non-icon assets in the canonical asset order (type rank, then path).
 * Derived from content-addressed inputs only, never from file timestamps,
 * which change on checkout, copy or touch without any content change.
 */
function precacheOrder(assets) {
  return sortAssets(assets.filter((a) => a.kind !== 'icon'));
}

module.exports = { scanAssets, sortAssets, precacheOrder, classify };
