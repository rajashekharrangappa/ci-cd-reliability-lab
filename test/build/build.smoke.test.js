'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { build } = require('../../tools/build');
const { packageRelease } = require('../../tools/release/package');
const { readTar } = require('../../tools/release/tar');
const zlib = require('zlib');
const { ROOT, tmpDir, loadClient } = require('../helpers/fixtures');

let result;
let outDir;

test.before(async () => {
  outDir = tmpDir();
  result = await build({ outDir, quiet: true });
});

test('build emits html, runtime, css, chunks, manifest and build-info', () => {
  const files = result.outputs.map((o) => o.file);
  for (const expected of ['index.html', 'sw.js', 'asset-manifest.json', 'build-info.json']) assert.ok(files.includes(expected), expected);
  assert.ok(files.some((f) => /^js\/runtime\.[0-9a-f]{10}\.js$/.test(f)));
  assert.ok(files.some((f) => /^css\/styles\.[0-9a-f]{10}\.css$/.test(f)));
  for (const entry of ['app', 'dashboard', 'work-orders', 'technicians', 'vendor']) {
    assert.ok(files.some((f) => new RegExp(`^js/${entry}\\.[0-9a-f]{10}\\.js$`).test(f)), entry);
  }
});

test('every file referenced by index.html and the manifest exists', () => {
  const html = fs.readFileSync(path.join(outDir, 'index.html'), 'utf8');
  const refs = [...html.matchAll(/(?:href|src)="\/([^"#]+)"/g)].map((m) => m[1]);
  assert.ok(refs.length >= 4);
  for (const ref of refs) assert.ok(fs.existsSync(path.join(outDir, ref)), ref);
  const manifest = JSON.parse(fs.readFileSync(path.join(outDir, 'asset-manifest.json'), 'utf8'));
  for (const file of Object.values(manifest.files)) assert.ok(fs.existsSync(path.join(outDir, file)), file);
});

test('stylesheet references resolve to emitted assets', () => {
  const cssFile = result.outputs.find((o) => o.file.startsWith('css/')).file;
  const css = fs.readFileSync(path.join(outDir, cssFile), 'utf8');
  const urls = [...css.matchAll(/url\("\/([^"]+)"\)/g)].map((m) => m[1]);
  assert.ok(urls.length >= 2);
  for (const url of urls) assert.ok(fs.existsSync(path.join(outDir, url)), url);
  assert.ok(css.indexOf('--fb-primary:#1e40af') < css.indexOf('--fb-primary:#93c5fd'), 'dark theme overrides base tokens');
});

test('bundles execute: runtime boots app and lazily loads every page', async () => {
  const { fb, loaded } = loadClient(outDir);
  for (const page of ['dashboard', 'work-orders', 'technicians']) {
    const mod = await fb.load(page);
    assert.equal(typeof mod.mount, 'function', page);
    assert.equal(typeof mod.title, 'string');
  }
  const app = await fb.load('app');
  assert.deepEqual([...app.ROUTES], ['dashboard', 'work-orders', 'technicians']);
  assert.ok(loaded.length >= 5);
  assert.ok(fb.assets['icons.svg']);
});

test('build-info describes the build', () => {
  const info = JSON.parse(fs.readFileSync(path.join(outDir, 'build-info.json'), 'utf8'));
  assert.equal(info.name, 'fieldbook');
  assert.equal(info.version, require(path.join(ROOT, 'package.json')).version);
  assert.ok(info.toolchain.terser);
});

test('release package contains every dist file plus checksums', async () => {
  const relDir = tmpDir();
  const rel = await packageRelease({ distDir: outDir, outDir: relDir });
  const entries = readTar(zlib.gunzipSync(fs.readFileSync(rel.archive)));
  assert.equal(entries.length, result.outputs.length);
  assert.ok(entries.every((e) => e.name.startsWith('fieldbook-1.4.2/')));
  const sums = fs.readFileSync(path.join(relDir, 'SHA256SUMS'), 'utf8').trim().split('\n');
  assert.equal(sums.length, entries.length + 1);
  assert.match(sums[0], new RegExp(`^${rel.sha256}  fieldbook-1.4.2.tar.gz$`));
});

test('non-minified build is readable and still executes', async () => {
  const dir = tmpDir();
  await build({ outDir: dir, minify: false, quiet: true });
  const { fb } = loadClient(dir);
  const page = await fb.load('work-orders');
  assert.equal(typeof page.mount, 'function');
});
