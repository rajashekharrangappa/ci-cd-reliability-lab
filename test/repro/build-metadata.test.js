'use strict';

/**
 * Generated files should be a function of the source tree only, not of when,
 * where or by whom the build ran.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { build } = require('../../tools/build');
const { tmpDir } = require('../helpers/fixtures');

const TEXT = /\.(js|css|html|json|svg)$/;
let first;
let second;

function readText(outDir) {
  return Object.fromEntries(
    first.outputs.map((o) => o.file).filter((f) => TEXT.test(f)).map((f) => [f, fs.readFileSync(path.join(outDir, f), 'utf8')])
  );
}

test.before(async () => {
  first = await build({ outDir: tmpDir(), quiet: true });
  second = await build({ outDir: tmpDir(), quiet: true });
});

test('no generated file embeds the wall-clock build time', () => {
  const stamp = first.info.builtAt;
  const epoch = String(Date.parse(stamp));
  const offenders = Object.entries(readText(first.outDir))
    .filter(([, text]) => text.includes(stamp) || text.includes(epoch))
    .map(([file]) => file);
  assert.deepEqual(offenders, [], `files containing ${stamp} / ${epoch}`);
});

test('no generated file embeds the build host or account', () => {
  const host = os.hostname();
  let user = null;
  try { user = os.userInfo().username; } catch { user = null; }
  const offenders = Object.entries(readText(first.outDir))
    .filter(([, text]) => text.includes(host) || (user && user.length > 2 && text.includes(`"${user}"`)))
    .map(([file]) => file);
  assert.deepEqual(offenders, []);
});

test('index.html is identical across builds', () => {
  const a = fs.readFileSync(path.join(first.outDir, 'index.html'), 'utf8');
  const b = fs.readFileSync(path.join(second.outDir, 'index.html'), 'utf8');
  assert.equal(b, a);
});

test('build-info.json is identical across builds of the same tree', () => {
  const a = JSON.parse(fs.readFileSync(path.join(first.outDir, 'build-info.json'), 'utf8'));
  const b = JSON.parse(fs.readFileSync(path.join(second.outDir, 'build-info.json'), 'utf8'));
  const changed = Object.keys({ ...a, ...b }).filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k]));
  assert.deepEqual(changed, [], `volatile build-info fields: ${changed.join(', ')}`);
});

test('service worker cache version is stable when nothing changed', () => {
  const version = (dir) => fs.readFileSync(path.join(dir, 'sw.js'), 'utf8').match(/const CACHE_VERSION = (.+);/)[1];
  assert.equal(version(second.outDir), version(first.outDir));
});

test('asset-manifest.json is identical across builds', () => {
  const a = fs.readFileSync(path.join(first.outDir, 'asset-manifest.json'), 'utf8');
  const b = fs.readFileSync(path.join(second.outDir, 'asset-manifest.json'), 'utf8');
  assert.equal(b, a);
});
