#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const { build, ROOT } = require('../tools/build');

const HELP = `Usage: node scripts/build.js [options]

Options:
  --out <dir>        Output directory (default: dist)
  --no-minify        Skip JS minification and keep CSS readable
  --workers <n>      Minifier worker threads (default: cpus - 1)
  --trace <file>     Write module/asset/chunk ordering details to <file> (JSON)
  --quiet            Only print errors
  -h, --help         Show this help

Environment:
  FIELDBOOK_BUILD_DEBUG=1   Verbose per-asset/module/chunk logging
`;

function parseArgs(argv) {
  const opts = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    switch (arg) {
      case '--out': opts.outDir = argv[++i]; break;
      case '--no-minify': opts.minify = false; break;
      case '--workers': opts.workers = Number(argv[++i]); break;
      case '--trace': opts.traceFile = argv[++i]; break;
      case '--quiet': opts.quiet = true; break;
      case '-h':
      case '--help': process.stdout.write(HELP); process.exit(0); break;
      default:
        process.stderr.write(`Unknown option: ${arg}\n\n${HELP}`);
        process.exit(2);
    }
  }
  return opts;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const result = await build({ ...opts, trace: !!opts.traceFile });
  if (opts.traceFile) {
    const file = path.resolve(ROOT, opts.traceFile);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify({ buildId: result.info.buildId, builtAt: result.info.builtAt, ...result.trace }, null, 2) + '\n');
    if (!opts.quiet) process.stdout.write(`  trace written to ${path.relative(process.cwd(), file)}\n`);
  }
}

main().catch((err) => {
  process.stderr.write(`\nBuild failed: ${err.stack || err.message}\n`);
  process.exit(1);
});
