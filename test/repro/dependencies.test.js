'use strict';

/**
 * The toolchain that produces release artifacts should be fully determined
 * by what is committed to the repository.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { ROOT } = require('../helpers/fixtures');

const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const lock = JSON.parse(fs.readFileSync(path.join(ROOT, 'package-lock.json'), 'utf8'));
const declared = { ...pkg.dependencies, ...pkg.devDependencies };
const workflowsDir = path.join(ROOT, '.github/workflows');
const workflows = fs.readdirSync(workflowsDir).filter((f) => /\.ya?ml$/.test(f)).map((f) => ({ file: f, text: fs.readFileSync(path.join(workflowsDir, f), 'utf8') }));

/** Splits a workflow into { jobName: text } using indentation. */
function jobsOf(text) {
  const lines = text.split('\n');
  const start = lines.findIndex((l) => /^jobs:\s*$/.test(l));
  const jobs = {};
  let current = null;
  for (const line of lines.slice(start + 1)) {
    const m = line.match(/^ {2}([\w-]+):\s*$/);
    if (m) { current = m[1]; jobs[current] = ''; continue; }
    if (/^\S/.test(line)) break;
    if (current) jobs[current] += line + '\n';
  }
  return jobs;
}

test('every declared dependency resolves to exactly one version', () => {
  const loose = Object.entries(declared).filter(([, spec]) => !/^\d+\.\d+\.\d+$/.test(spec));
  assert.deepEqual(loose, [], `specifiers that accept more than one version: ${loose.map(([n, s]) => `${n}@${s}`).join(', ')}`);
});

test('package-lock.json root entry mirrors package.json', () => {
  const root = lock.packages[''];
  assert.deepEqual(root.dependencies || {}, pkg.dependencies || {});
  assert.deepEqual(root.devDependencies || {}, pkg.devDependencies || {});
});

test('installed packages match the versions recorded in package-lock.json', () => {
  const mismatched = [];
  for (const [key, meta] of Object.entries(lock.packages)) {
    if (!key.startsWith('node_modules/')) continue;
    const manifest = path.join(ROOT, key, 'package.json');
    if (!fs.existsSync(manifest)) { mismatched.push(`${key} (missing)`); continue; }
    const installed = JSON.parse(fs.readFileSync(manifest, 'utf8')).version;
    if (installed !== meta.version) mismatched.push(`${key} ${installed} != ${meta.version}`);
  }
  assert.deepEqual(mismatched, []);
});

test('every CI job installs dependencies strictly from the lockfile', () => {
  const offenders = [];
  for (const wf of workflows) {
    for (const [job, text] of Object.entries(jobsOf(wf.text))) {
      if (/\bnpm (install|i)\b(?!-)/.test(text)) offenders.push(`${wf.file}#${job}`);
    }
  }
  assert.deepEqual(offenders, []);
});

test('jobs that produce artifacts run the Node.js version pinned in .nvmrc', () => {
  const pinned = fs.readFileSync(path.join(ROOT, '.nvmrc'), 'utf8').trim();
  const offenders = [];
  for (const wf of workflows) {
    for (const [job, text] of Object.entries(jobsOf(wf.text))) {
      if (!/npm run (build|package|release)\b/.test(text)) continue;
      if (/node-version-file:\s*['"]?\.nvmrc/.test(text)) continue;
      const m = text.match(/node-version:\s*['"]?([^'"\n]+)/);
      const version = m ? m[1].trim() : '(unspecified)';
      if (version !== pinned) offenders.push(`${wf.file}#${job}: ${version}`);
    }
  }
  assert.deepEqual(offenders, [], `.nvmrc pins ${pinned}`);
});
