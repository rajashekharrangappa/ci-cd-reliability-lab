'use strict';

/**
 * Two builds of the same, unmodified source tree should produce
 * byte-identical output.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { build } = require('../../tools/build');
const { tmpDir, shaTree } = require('../helpers/fixtures');

const builds = [];

test.before(async () => {
  for (let i = 0; i < 2; i += 1) {
    const outDir = tmpDir(`fieldbook-repro-${i}-`);
    await build({ outDir, quiet: true });
    builds.push(shaTree(outDir));
  }
});

test('consecutive builds emit the same file names', () => {
  assert.deepEqual(Object.keys(builds[1]), Object.keys(builds[0]));
});

test('consecutive builds emit byte-identical files (SHA-256)', () => {
  const differing = Object.keys(builds[0]).filter((f) => builds[0][f] !== builds[1][f]);
  assert.deepEqual(differing, [], `files with differing SHA-256:\n  ${differing.join('\n  ')}`);
});

test('non-minified consecutive builds are byte-identical', async () => {
  const a = tmpDir();
  const b = tmpDir();
  await build({ outDir: a, minify: false, quiet: true });
  await build({ outDir: b, minify: false, quiet: true });
  const ha = shaTree(a);
  const hb = shaTree(b);
  const all = [...new Set([...Object.keys(ha), ...Object.keys(hb)])].sort();
  const differing = all.filter((f) => ha[f] !== hb[f]);
  assert.deepEqual(differing, []);
});
