'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { spawnSync } = require('child_process');
const { createTar, readTar } = require('../../tools/release/tar');
const { tmpDir } = require('../helpers/fixtures');

const entries = [
  { name: 'pkg/index.html', content: Buffer.from('<!doctype html>'), mode: 0o644, uid: 501, gid: 20, uname: 'ci', gname: 'staff', mtime: 1700000000 },
  { name: 'pkg/' + 'd'.repeat(90) + '/chunk-with-long-name.js', content: Buffer.alloc(1300, 7), mode: 0o644, uid: 0, gid: 0, uname: '', gname: '', mtime: 1700000001 },
];

test('createTar output round-trips through readTar', () => {
  const back = readTar(createTar(entries));
  assert.equal(back.length, 2);
  assert.equal(back[0].name, 'pkg/index.html');
  assert.equal(back[0].uname, 'ci');
  assert.equal(back[0].mtime, 1700000000);
  assert.equal(back[1].name, entries[1].name);
  assert.equal(back[1].size, 1300);
  assert.ok(back[1].content.equals(entries[1].content));
});

test('archives are readable by the system tar', { skip: spawnSync('tar', ['--version']).status !== 0 && 'tar not available' }, () => {
  const dir = tmpDir();
  const file = path.join(dir, 'x.tar.gz');
  fs.writeFileSync(file, zlib.gzipSync(createTar(entries)));
  const res = spawnSync('tar', ['-tzf', file], { encoding: 'utf8' });
  assert.equal(res.status, 0, res.stderr);
  assert.deepEqual(res.stdout.trim().split('\n'), entries.map((e) => e.name));
  const extract = spawnSync('tar', ['-xzf', file, '-C', dir], { encoding: 'utf8' });
  assert.equal(extract.status, 0, extract.stderr);
  assert.equal(fs.readFileSync(path.join(dir, 'pkg/index.html'), 'utf8'), '<!doctype html>');
});
