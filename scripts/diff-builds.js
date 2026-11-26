#!/usr/bin/env node
'use strict';

/**
 * Compares two build output directories file by file.
 *
 *   node scripts/diff-builds.js <dirA> <dirB> [--context N] [--strip-hashes]
 *
 * Reports files present on only one side and, for files whose SHA-256
 * differs, prints the first differing region of each side. JSON files are
 * compared key by key.
 *
 * --strip-hashes pairs files by their logical name (js/app.3f9c0e1a2b.js ->
 * js/app.js) so content-hashed outputs can be compared across builds.
 */
const fs = require('fs');
const path = require('path');
const { checksums } = require('./checksums');

const HASH_IN_NAME = /\.[0-9a-f]{8,}(\.[a-z0-9]+)$/i;
const TEXT = new Set(['.js', '.css', '.html', '.json', '.svg', '.txt', '']);

function flatten(value, prefix = '', out = {}) {
  if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) flatten(v, prefix ? `${prefix}.${k}` : k, out);
  } else {
    out[prefix] = value;
  }
  return out;
}

function firstDifference(a, b, context) {
  let i = 0;
  const max = Math.min(a.length, b.length);
  while (i < max && a[i] === b[i]) i += 1;
  const start = Math.max(0, i - context);
  const show = (s) => JSON.stringify(s.slice(start, i + context));
  return { offset: i, a: show(a), b: show(b) };
}

async function main() {
  const args = process.argv.slice(2);
  const ctxIdx = args.indexOf('--context');
  const context = ctxIdx === -1 ? 60 : Number(args.splice(ctxIdx, 2)[1]);
  const stripIdx = args.indexOf('--strip-hashes');
  const strip = stripIdx !== -1;
  if (strip) args.splice(stripIdx, 1);
  const [dirA, dirB] = args;
  if (!dirA || !dirB) {
    process.stderr.write('Usage: node scripts/diff-builds.js <dirA> <dirB> [--context N]\n');
    process.exit(2);
  }
  const [a, b] = await Promise.all([checksums(dirA), checksums(dirB)]);
  const keyOf = (file) => (strip ? file.replace(HASH_IN_NAME, '$1') : file);
  const mapA = new Map(a.map((r) => [keyOf(r.file), r]));
  const mapB = new Map(b.map((r) => [keyOf(r.file), r]));
  let differences = 0;

  for (const file of [...mapA.keys()].filter((f) => !mapB.has(f))) {
    differences += 1;
    process.stdout.write(`only in ${dirA}: ${file}\n`);
  }
  for (const file of [...mapB.keys()].filter((f) => !mapA.has(f))) {
    differences += 1;
    process.stdout.write(`only in ${dirB}: ${file}\n`);
  }

  for (const [file, ra] of mapA) {
    const rb = mapB.get(file);
    if (!rb || ra.sha256 === rb.sha256) continue;
    differences += 1;
    const names = ra.file === rb.file ? '' : `  (${ra.file} vs ${rb.file})`;
    process.stdout.write(`\n~ ${file}${names}\n    ${ra.sha256}\n    ${rb.sha256}\n`);
    const ext = path.extname(file);
    if (!TEXT.has(ext)) {
      process.stdout.write(`    (binary, ${ra.size} vs ${rb.size} bytes)\n`);
      continue;
    }
    const ta = fs.readFileSync(path.join(dirA, ra.file), 'utf8');
    const tb = fs.readFileSync(path.join(dirB, rb.file), 'utf8');
    if (ext === '.json') {
      const fa = flatten(JSON.parse(ta));
      const fb = flatten(JSON.parse(tb));
      const keys = new Set([...Object.keys(fa), ...Object.keys(fb)]);
      let changed = 0;
      for (const key of keys) {
        if (fa[key] !== fb[key]) {
          changed += 1;
          process.stdout.write(`    ${key}: ${JSON.stringify(fa[key])} -> ${JSON.stringify(fb[key])}\n`);
        }
      }
      if (!changed) process.stdout.write('    (same keys and values; key order or formatting differs)\n');
    } else {
      const d = firstDifference(ta, tb, context);
      process.stdout.write(`    first difference at char ${d.offset}:\n      A: ${d.a}\n      B: ${d.b}\n`);
    }
  }

  process.stdout.write(`\n${differences} difference(s)\n`);
  process.exit(differences ? 1 : 0);
}

main().catch((err) => {
  process.stderr.write(`${err.message}\n`);
  process.exit(2);
});
