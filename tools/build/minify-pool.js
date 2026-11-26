'use strict';

const path = require('path');
const { Worker } = require('worker_threads');

/**
 * Minifies modules in parallel across a pool of worker threads (#231).
 *
 * jobs: [{ id, code, label }]
 * Resolves with a Map of id -> { code, ms }, iterating in `jobs` order
 * regardless of which worker finished first. `onResult` still fires in
 * completion order (it is used for progress/trace output only).
 */
function minifyInPool(jobs, { workers = 2, terserOptions = {}, onResult } = {}) {
  return new Promise((resolve, reject) => {
    const results = new Map();
    const queue = jobs.slice();
    const pool = [];
    let active = 0;
    let failed = false;

    if (!queue.length) {
      resolve(results);
      return;
    }

    const shutdown = () => Promise.all(pool.map((w) => w.terminate()));

    function feed(worker) {
      const job = queue.shift();
      if (!job) return false;
      active += 1;
      worker.currentJob = job;
      worker.postMessage({ id: job.id, code: job.code, options: terserOptions });
      return true;
    }

    const size = Math.max(1, Math.min(workers, queue.length));
    for (let i = 0; i < size; i += 1) {
      const worker = new Worker(path.join(__dirname, 'minify-worker.js'));
      pool.push(worker);
      worker.on('message', (msg) => {
        active -= 1;
        if (failed) return;
        if (msg.error) {
          failed = true;
          shutdown().finally(() => reject(new Error(`minify failed for ${worker.currentJob.label}: ${msg.error}`)));
          return;
        }
        results.set(msg.id, { code: msg.code, ms: msg.ms });
        if (onResult) onResult(msg.id, msg.ms);
        if (!feed(worker) && active === 0) {
          const ordered = new Map(jobs.map((job) => [job.id, results.get(job.id)]));
          shutdown().then(() => resolve(ordered), reject);
        }
      });
      worker.on('error', (err) => {
        if (failed) return;
        failed = true;
        shutdown().finally(() => reject(err));
      });
      feed(worker);
    }
  });
}

module.exports = { minifyInPool };
