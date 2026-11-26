#!/usr/bin/env node
'use strict';

/**
 * Prints, for each dependency declared in package.json: the declared
 * specifier, the version recorded in package-lock.json, and the version
 * actually installed in node_modules. Optionally (--registry) also asks the
 * npm registry for the newest version the specifier would accept today.
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(path.join(ROOT, file), 'utf8'));
  } catch {
    return null;
  }
}

function newestMatching(name, spec) {
  try {
    const out = execFileSync('npm', ['view', `${name}@${spec}`, 'version', '--json'], { cwd: ROOT, stdio: ['ignore', 'pipe', 'ignore'] });
    const parsed = JSON.parse(out.toString());
    return Array.isArray(parsed) ? parsed[parsed.length - 1] : parsed;
  } catch {
    return '?';
  }
}

const pkg = readJson('package.json');
const lock = readJson('package-lock.json');
const useRegistry = process.argv.includes('--registry');
const rows = [];

for (const field of ['dependencies', 'devDependencies', 'optionalDependencies']) {
  for (const [name, spec] of Object.entries(pkg[field] || {})) {
    const locked = lock && lock.packages && lock.packages[`node_modules/${name}`];
    const installed = readJson(`node_modules/${name}/package.json`);
    rows.push({
      name,
      field: field.replace('Dependencies', ''),
      spec,
      locked: locked ? locked.version : '(not in lock)',
      installed: installed ? installed.version : '(not installed)',
      registry: useRegistry ? newestMatching(name, spec) : undefined,
    });
  }
}

const cols = ['name', 'field', 'spec', 'locked', 'installed', ...(useRegistry ? ['registry'] : [])];
const widths = cols.map((c) => Math.max(c.length, ...rows.map((r) => String(r[c]).length)));
const line = (vals) => vals.map((v, i) => String(v).padEnd(widths[i])).join('  ');
process.stdout.write(line(cols) + '\n' + line(widths.map((w) => '-'.repeat(w))) + '\n');
for (const r of rows) process.stdout.write(line(cols.map((c) => r[c])) + '\n');

if (lock) {
  const transitive = Object.keys(lock.packages || {}).filter((k) => k.startsWith('node_modules/')).length;
  process.stdout.write(`\npackage-lock.json: lockfileVersion ${lock.lockfileVersion}, ${transitive} packages\n`);
}
process.stdout.write(`node ${process.version}, npm ${(() => { try { return execFileSync('npm', ['-v']).toString().trim(); } catch { return '?'; } })()}\n`);
