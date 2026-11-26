'use strict';

/**
 * Chunk names, module ids and chunk contents should be a function of the
 * source code, not of I/O or worker scheduling.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fsp = require('fs/promises');
const path = require('path');
const { buildGraph } = require('../../tools/build/module-graph');
const { splitChunks } = require('../../tools/build/chunker');
const { renderChunk } = require('../../tools/build/bundle');
const { build } = require('../../tools/build');
const { walk } = require('../../tools/build/fs-walk');
const { ROOT, tmpDir } = require('../helpers/fixtures');

const config = require('../../build.config.js');
const SRC = path.join(ROOT, 'src');

/** A readFile whose latency depends on the file, to emulate a busy disk. */
async function delayedReader(order) {
  const files = (await walk(path.join(SRC, 'client'))).map((f) => f.abs).sort();
  if (order === 'reverse') files.reverse();
  return async (abs, enc) => {
    const content = await fsp.readFile(abs, enc);
    await new Promise((r) => setTimeout(r, files.indexOf(abs) * 2));
    return content;
  };
}

async function graphWith(order) {
  return buildGraph({ srcDir: SRC, entries: config.entries, vendorDir: config.vendorDir, readFile: await delayedReader(order) });
}

const idsByPath = (graph) => Object.fromEntries([...graph.modules.values()].map((m) => [m.rel, m.id]).sort());

test('module ids do not depend on file read timing', async () => {
  const a = await graphWith('forward');
  const b = await graphWith('reverse');
  assert.deepEqual(idsByPath(b), idsByPath(a));
});

test('shared chunk names and membership do not depend on file read timing', async () => {
  const describe = (graph) => splitChunks(graph, Object.keys(config.entries))
    .map((c) => `${c.name}: ${c.modules.map((m) => m.rel).sort().join(', ')}`)
    .sort();
  const a = describe(await graphWith('forward'));
  const b = describe(await graphWith('reverse'));
  assert.deepEqual(b, a);
});

test('a module shared by the same set of entries always lands in the same chunk', async () => {
  const graph = await graphWith('forward');
  const chunks = splitChunks(graph, Object.keys(config.entries)).filter((c) => c.kind === 'shared');
  const bySet = new Map();
  for (const chunk of chunks) {
    const key = [...new Set(chunk.modules.flatMap((m) => [...m.usedBy]))].sort().join('+');
    bySet.set(key, [...(bySet.get(key) || []), chunk.name]);
  }
  const split = [...bySet.entries()].filter(([, names]) => names.length > 1);
  assert.deepEqual(split, [], 'entry sets spread across more than one shared chunk');
});

test('chunk content does not depend on minifier completion order', () => {
  const chunk = { name: 'shared-x', kind: 'shared', ids: new Set([3, 7, 11]) };
  const results = { 3: { code: 'a()' }, 7: { code: 'b()' }, 11: { code: 'c()' } };
  const inOrder = new Map([3, 7, 11].map((id) => [id, results[id]]));
  const shuffled = new Map([11, 3, 7].map((id) => [id, results[id]]));
  assert.equal(renderChunk(chunk, shuffled), renderChunk(chunk, inOrder));
});

test('chunk file names are identical across consecutive builds', async () => {
  const a = await build({ outDir: tmpDir(), quiet: true });
  const b = await build({ outDir: tmpDir(), quiet: true });
  assert.deepEqual(Object.values(b.chunks).sort(), Object.values(a.chunks).sort());
});

test('chunk file names are identical across builds with banners disabled', async () => {
  // Rules out the banner as the only source of hash drift.
  const fs = require('fs');
  const root = require('../helpers/fixtures').copyProject(tmpDir('fieldbook-nobanner-'));
  const cfgPath = path.join(root, 'build.config.js');
  fs.writeFileSync(cfgPath, fs.readFileSync(cfgPath, 'utf8').replace('banner: true', 'banner: false'));
  const names = [];
  for (let i = 0; i < 3; i += 1) {
    const r = await build({ rootDir: root, outDir: path.join(root, `out-${i}`), quiet: true });
    names.push(Object.values(r.chunks).sort());
  }
  assert.deepEqual(names[1], names[0]);
  assert.deepEqual(names[2], names[0]);
});
