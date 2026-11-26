#!/usr/bin/env node
'use strict';

/**
 * Test runner wrapper. Resolves suites to explicit file lists so behaviour
 * is the same across Node versions (directory/glob handling of `node --test`
 * changed between 18, 20 and 22).
 *
 *   node scripts/run-tests.js unit     server, client and build-tool tests
 *   node scripts/run-tests.js repro    build reproducibility suite
 *   node scripts/run-tests.js all
 */
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const SUITES = {
  unit: ['test/server', 'test/client', 'test/build'],
  repro: ['test/repro'],
};
SUITES.all = [...SUITES.unit, ...SUITES.repro];

function collect(dir) {
  const abs = path.join(ROOT, dir);
  if (!fs.existsSync(abs)) return [];
  return fs
    .readdirSync(abs, { withFileTypes: true })
    .flatMap((e) => (e.isDirectory() ? collect(path.join(dir, e.name)) : e.name.endsWith('.test.js') ? [path.join(dir, e.name)] : []))
    .sort();
}

const suite = process.argv[2] || 'unit';
if (!SUITES[suite]) {
  process.stderr.write(`Unknown suite "${suite}". Expected one of: ${Object.keys(SUITES).join(', ')}\n`);
  process.exit(2);
}
const files = SUITES[suite].flatMap(collect);
const extra = process.argv.slice(3);
const res = spawnSync(process.execPath, ['--test', ...extra, ...files], { cwd: ROOT, stdio: 'inherit' });
process.exit(res.status === null ? 1 : res.status);
