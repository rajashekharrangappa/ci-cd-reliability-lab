'use strict';

/**
 * The order in which files are discovered on disk (or their timestamps)
 * should not leak into generated output.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { scanAssets, sortAssets } = require('../../tools/build/asset-scanner');
const { collectStyles, orderStyles } = require('../../tools/build/css');
const { buildSprite } = require('../../tools/build/sprite');
const { build } = require('../../tools/build');
const { ROOT, tmpDir, copyProject } = require('../helpers/fixtures');

const ASSETS = path.join(ROOT, 'src/assets');
const STYLES = path.join(ROOT, 'src/styles');

test('sorted asset order does not depend on discovery order', async () => {
  const assets = await scanAssets(ASSETS);
  const forward = sortAssets(assets.slice()).map((a) => a.rel);
  const reversed = sortAssets(assets.slice().reverse()).map((a) => a.rel);
  assert.deepEqual(reversed, forward);
});

test('icon sprite content does not depend on discovery order', async () => {
  const icons = (await scanAssets(ASSETS)).filter((a) => a.kind === 'icon');
  const a = buildSprite(sortAssets(icons.slice()));
  const b = buildSprite(sortAssets(icons.slice().reverse()));
  assert.equal(b, a);
});

test('stylesheet concatenation order does not depend on discovery order', async () => {
  const sources = await collectStyles(STYLES);
  const forward = orderStyles(sources.slice()).map((s) => s.rel);
  const reversed = orderStyles(sources.slice().reverse()).map((s) => s.rel);
  assert.deepEqual(reversed, forward);
});

test('asset order in the manifest is stable across builds', async () => {
  const orders = [];
  for (let i = 0; i < 3; i += 1) {
    const out = tmpDir();
    await build({ outDir: out, quiet: true });
    orders.push(Object.keys(JSON.parse(fs.readFileSync(path.join(out, 'asset-manifest.json'), 'utf8')).files));
  }
  assert.deepEqual(orders[1], orders[0]);
  assert.deepEqual(orders[2], orders[0]);
});

test('touching an asset without changing it does not change the service worker precache list', async () => {
  const root = copyProject(tmpDir('fieldbook-touch-'));
  const precache = (dir) => JSON.parse(fs.readFileSync(path.join(dir, 'sw.js'), 'utf8').match(/const PRECACHE = (\[[\s\S]*?\]);/)[1]);

  const before = path.join(root, 'out-1');
  await build({ rootDir: root, outDir: before, quiet: true });

  const assetsOnly = (list) => list.filter((u) => u.startsWith('/assets/images/'));

  // e.g. a fresh git checkout, or an editor that rewrites on save. Touch the
  // asset currently listed last so any timestamp sensitivity is visible.
  const last = assetsOnly(precache(before)).pop();
  const source = last.replace(/^\/assets\//, '').replace(/\.[0-9a-f]{10}(\.\w+)$/, '$1');
  const future = new Date(Date.now() + 3600 * 1000);
  fs.utimesSync(path.join(root, 'src/assets', source), future, future);
  const after = path.join(root, 'out-2');
  await build({ rootDir: root, outDir: after, quiet: true });

  assert.deepEqual(assetsOnly(precache(after)), assetsOnly(precache(before)));
});
