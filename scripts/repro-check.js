#!/usr/bin/env node
'use strict';

/**
 * Builds the current working tree several times from scratch and compares
 * the SHA-256 of every output file across runs.
 *
 *   node scripts/repro-check.js [--runs N] [--package] [--no-minify] [--delay ms] [--keep]
 *
 * Each run is a separate `node scripts/build.js` process writing into
 * .repro/run-<n>/dist. With --package each run is also packaged into
 * .repro/run-<n>/release. A JSON report is written to .repro/report.json.
 * Exits 1 when any file differs between runs.
 */
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { checksums } = require('./checksums');

const ROOT = path.resolve(__dirname, '..');
const WORK = path.join(ROOT, '.repro');

function parseArgs(argv) {
  const opts = { runs: 2, package: false, minify: true, delay: 0, keep: false };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--runs') opts.runs = Math.max(2, Number(argv[++i]));
    else if (a === '--package') opts.package = true;
    else if (a === '--no-minify') opts.minify = false;
    else if (a === '--delay') opts.delay = Number(argv[++i]);
    else if (a === '--keep') opts.keep = true;
    else {
      process.stderr.write(`Unknown option: ${a}\n`);
      process.exit(2);
    }
  }
  return opts;
}

function run(cmd, args) {
  const res = spawnSync(process.execPath, [cmd, ...args], { cwd: ROOT, encoding: 'utf8' });
  if (res.status !== 0) {
    process.stderr.write(res.stdout + res.stderr);
    throw new Error(`${path.basename(cmd)} exited with ${res.status}`);
  }
  return res.stdout;
}

function sleep(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (!opts.keep) fs.rmSync(WORK, { recursive: true, force: true });
  fs.mkdirSync(WORK, { recursive: true });

  const runs = [];
  for (let n = 1; n <= opts.runs; n += 1) {
    const dir = path.join(WORK, `run-${n}`);
    const dist = path.join(dir, 'dist');
    process.stdout.write(`run ${n}/${opts.runs}: build`);
    run('scripts/build.js', ['--quiet', '--out', path.relative(ROOT, dist), ...(opts.minify ? [] : ['--no-minify'])]);
    const record = { run: n, dist: path.relative(ROOT, dist), files: await checksums(dist) };
    if (opts.package) {
      process.stdout.write(', package');
      const rel = path.join(dir, 'release');
      run('scripts/package.js', ['--dist', path.relative(ROOT, dist), '--out', path.relative(ROOT, rel)]);
      record.release = await checksums(rel);
    }
    process.stdout.write('\n');
    runs.push(record);
    if (opts.delay && n < opts.runs) sleep(opts.delay);
  }

  const compare = (key) => {
    const paths = new Set();
    runs.forEach((r) => (r[key] || []).forEach((f) => paths.add(f.file)));
    return [...paths].sort().map((file) => {
      const hashes = runs.map((r) => {
        const hit = (r[key] || []).find((f) => f.file === file);
        return hit ? hit.sha256 : null;
      });
      return { file, hashes, stable: hashes.every((h) => h && h === hashes[0]) };
    });
  };

  const report = { runs: opts.runs, dist: compare('files'), release: opts.package ? compare('release') : null };
  fs.writeFileSync(path.join(WORK, 'report.json'), JSON.stringify({ ...report, detail: runs }, null, 2) + '\n');

  const print = (title, rows) => {
    process.stdout.write(`\n${title}\n`);
    const width = Math.max(...rows.map((r) => r.file.length));
    for (const row of rows) {
      const cells = row.hashes.map((h) => (h ? h.slice(0, 12) : '(missing)   ')).join('  ');
      process.stdout.write(`  ${row.stable ? 'same' : 'DIFF'}  ${row.file.padEnd(width)}  ${cells}\n`);
    }
    const bad = rows.filter((r) => !r.stable).length;
    process.stdout.write(`  ${rows.length - bad}/${rows.length} files identical across ${opts.runs} runs\n`);
    return bad;
  };

  let differing = print('dist/', report.dist);
  if (report.release) differing += print('release/', report.release);
  process.stdout.write(`\nreport: ${path.relative(process.cwd(), path.join(WORK, 'report.json'))}\n`);
  process.exit(differing ? 1 : 0);
}

main().catch((err) => {
  process.stderr.write(`${err.stack || err.message}\n`);
  process.exit(2);
});
