'use strict';

const pc = require('picocolors');

function createBuildLogger({ quiet = false, debug = !!process.env.FIELDBOOK_BUILD_DEBUG } = {}) {
  const out = (line) => {
    if (!quiet) process.stdout.write(line + '\n');
  };
  return {
    step: (msg) => out(`${pc.cyan('›')} ${msg}`),
    info: (msg) => out(`  ${msg}`),
    warn: (msg) => out(`${pc.yellow('!')} ${msg}`),
    success: (msg) => out(`${pc.green('✓')} ${msg}`),
    debug: (msg) => {
      if (debug && !quiet) process.stdout.write(pc.dim(`  [debug] ${msg}`) + '\n');
    },
    table: (rows) => {
      if (quiet) return;
      const width = Math.max(...rows.map((r) => r[0].length));
      for (const [name, size] of rows) out(`  ${pc.dim(name.padEnd(width))}  ${size}`);
    },
  };
}

function formatBytes(n) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} kB`;
  return `${(n / 1024 / 1024).toFixed(2)} MB`;
}

module.exports = { createBuildLogger, formatBytes };
