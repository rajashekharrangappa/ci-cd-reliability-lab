'use strict';

/**
 * The release archive is what customers verify against SHA256SUMS. Packaging
 * identical content should produce an identical archive.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { build } = require('../../tools/build');
const { packageRelease } = require('../../tools/release/package');
const { readTar } = require('../../tools/release/tar');
const { tmpDir, shaTree } = require('../helpers/fixtures');

let distDir;

test.before(async () => {
  distDir = tmpDir('fieldbook-dist-');
  await build({ outDir: distDir, quiet: true });
});

function entriesOf(archive) {
  return readTar(zlib.gunzipSync(fs.readFileSync(archive)));
}

test('re-packaging a copied dist (e.g. downloaded CI artifact) yields the same archive', async () => {
  const copy = tmpDir('fieldbook-dist-copy-');
  fs.cpSync(distDir, copy, { recursive: true });
  const later = new Date(Date.now() + 90 * 1000);
  for (const file of Object.keys(shaTree(copy))) fs.utimesSync(path.join(copy, file), later, later);
  assert.deepEqual(shaTree(copy), shaTree(distDir), 'precondition: identical file contents');

  const a = await packageRelease({ distDir, outDir: tmpDir() });
  const b = await packageRelease({ distDir: copy, outDir: tmpDir() });
  assert.equal(b.sha256, a.sha256);
});

test('archive entry order is stable across repeated packaging of the same dist', async () => {
  const orders = new Set();
  for (let i = 0; i < 5; i += 1) {
    const r = await packageRelease({ distDir, outDir: tmpDir() });
    orders.add(entriesOf(r.archive).map((e) => e.name).join('\n'));
  }
  assert.equal(orders.size, 1, `${orders.size} different entry orders observed`);
});

test('SHA256SUMS is identical for two packagings of the same dist', async () => {
  const outA = tmpDir();
  const outB = tmpDir();
  await packageRelease({ distDir, outDir: outA });
  await packageRelease({ distDir, outDir: outB });
  assert.equal(fs.readFileSync(path.join(outB, 'SHA256SUMS'), 'utf8'), fs.readFileSync(path.join(outA, 'SHA256SUMS'), 'utf8'));
});

test('end to end: build + package twice from the same tree gives the same archive checksum', async () => {
  const sums = [];
  for (let i = 0; i < 2; i += 1) {
    const dist = tmpDir();
    await build({ outDir: dist, quiet: true });
    sums.push((await packageRelease({ distDir: dist, outDir: tmpDir() })).sha256);
  }
  assert.equal(sums[1], sums[0]);
});
