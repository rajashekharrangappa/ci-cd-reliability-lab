'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { buildGraph, rewriteRequires, parseRequires } = require('../../tools/build/module-graph');
const { splitChunks } = require('../../tools/build/chunker');
const { ROOT } = require('../helpers/fixtures');

const SRC = path.join(ROOT, 'src');
const config = require('../../build.config.js');

function virtualFs(files) {
  return async (abs) => {
    const rel = path.relative('/v', abs).split(path.sep).join('/');
    if (!(rel in files)) {
      const err = new Error('ENOENT');
      err.code = 'ENOENT';
      throw err;
    }
    return files[rel];
  };
}

test('parseRequires resolves relative specifiers and de-duplicates', () => {
  const deps = parseRequires("var a = require('./a'); var b = require(\"../b.js\"); require('./a');", '/v/x/y.js', '/v');
  assert.deepEqual(deps.map((d) => d.abs), ['/v/x/a.js', '/v/b.js']);
});

test('bare specifiers are rejected with a helpful message', async () => {
  await assert.rejects(
    buildGraph({ srcDir: '/v', entries: { main: 'main.js' }, readFile: virtualFs({ 'main.js': "require('lodash')" }) }),
    /bare specifier "lodash"/
  );
});

test('missing modules report the importing file', async () => {
  await assert.rejects(
    buildGraph({ srcDir: '/v', entries: { main: 'main.js' }, readFile: virtualFs({ 'main.js': "require('./gone')" }) }),
    /main\.js: cannot resolve module gone\.js/
  );
});

test('the real client graph contains every entry and records usage', async () => {
  const graph = await buildGraph({ srcDir: SRC, entries: config.entries, vendorDir: config.vendorDir });
  const rels = [...graph.modules.values()].map((m) => m.rel);
  for (const entry of Object.values(config.entries)) assert.ok(rels.includes(entry), entry);
  const format = [...graph.modules.values()].find((m) => m.rel === 'client/lib/format.js');
  assert.deepEqual([...format.usedBy].sort(), ['dashboard', 'technicians', 'work-orders']);
  const emitter = [...graph.modules.values()].find((m) => m.rel === 'client/vendor/emitter.js');
  assert.equal(emitter.isVendor, true);
  const ids = [...graph.modules.values()].map((m) => m.id).sort((a, b) => a - b);
  assert.deepEqual(ids, ids.map((_, i) => i));
});

test('rewriteRequires substitutes numeric ids', async () => {
  const graph = await buildGraph({
    srcDir: '/v',
    entries: { main: 'main.js' },
    readFile: virtualFs({ 'main.js': "var x = require('./x');", 'x.js': 'module.exports = 1;' }),
  });
  const main = [...graph.modules.values()].find((m) => m.rel === 'main.js');
  const x = [...graph.modules.values()].find((m) => m.rel === 'x.js');
  assert.equal(rewriteRequires(main, graph.modules), `var x = require(${x.id});`);
});

test('splitChunks places every module in exactly one chunk', async () => {
  const graph = await buildGraph({ srcDir: SRC, entries: config.entries, vendorDir: config.vendorDir });
  const chunks = splitChunks(graph, Object.keys(config.entries));
  const placed = chunks.flatMap((c) => c.modules.map((m) => m.rel));
  assert.equal(placed.length, graph.modules.size);
  assert.equal(new Set(placed).size, graph.modules.size);
  const vendor = chunks.find((c) => c.name === 'vendor');
  assert.ok(vendor.modules.every((m) => m.rel.startsWith('client/vendor/')));
  for (const entry of chunks.filter((c) => c.kind === 'entry')) {
    assert.equal(typeof entry.entryId, 'number');
    for (const dep of entry.deps) assert.ok(chunks.some((c) => c.name === dep), `${entry.name} -> ${dep}`);
  }
});
