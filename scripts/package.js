#!/usr/bin/env node
'use strict';

const path = require('path');
const { packageRelease } = require('../tools/release/package');

function parseArgs(argv) {
  const opts = {};
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--dist') opts.distDir = argv[++i];
    else if (argv[i] === '--out') opts.outDir = argv[++i];
    else if (argv[i] === '-h' || argv[i] === '--help') {
      process.stdout.write('Usage: node scripts/package.js [--dist <dir>] [--out <dir>]\n');
      process.exit(0);
    } else {
      process.stderr.write(`Unknown option: ${argv[i]}\n`);
      process.exit(2);
    }
  }
  return opts;
}

packageRelease(parseArgs(process.argv.slice(2)))
  .then((result) => {
    process.stdout.write(`✓ Packaged ${result.entries} files\n`);
    process.stdout.write(`  ${path.relative(process.cwd(), result.archive)}\n`);
    process.stdout.write(`  sha256 ${result.sha256}\n`);
  })
  .catch((err) => {
    process.stderr.write(`Packaging failed: ${err.message}\n`);
    process.exit(1);
  });
