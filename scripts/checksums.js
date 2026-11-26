#!/usr/bin/env node
'use strict';

/**
 * Prints SHA-256 checksums for every file under a directory (default: dist),
 * in sha256sum(1) format, sorted by path.
 *
 *   node scripts/checksums.js [dir] [--json]
 */
const path = require('path');
const { walk } = require('../tools/build/fs-walk');
const { sha256File } = require('../tools/build/hash');

async function checksums(dir) {
  const files = await walk(path.resolve(dir));
  const rows = await Promise.all(files.map(async (f) => ({ file: f.rel, sha256: await sha256File(f.abs), size: f.size })));
  return rows.sort((a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : 0));
}

module.exports = { checksums };

if (require.main === module) {
  const args = process.argv.slice(2);
  const json = args.includes('--json');
  const dir = args.find((a) => !a.startsWith('--')) || 'dist';
  checksums(dir)
    .then((rows) => {
      if (json) process.stdout.write(JSON.stringify(rows, null, 2) + '\n');
      else for (const r of rows) process.stdout.write(`${r.sha256}  ${r.file}\n`);
    })
    .catch((err) => {
      process.stderr.write(`${err.message}\n`);
      process.exit(1);
    });
}
