#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
for (const dir of ['dist', 'release', '.repro', '.build-trace']) {
  fs.rmSync(path.join(ROOT, dir), { recursive: true, force: true });
}
process.stdout.write('cleaned dist/, release/, .repro/, .build-trace/\n');
