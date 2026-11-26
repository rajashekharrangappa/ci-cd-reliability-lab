'use strict';

const { parentPort } = require('worker_threads');
const { minify } = require('terser');

parentPort.on('message', async (job) => {
  const started = Date.now();
  try {
    const result = await minify(job.code, job.options);
    parentPort.postMessage({ id: job.id, code: result.code, ms: Date.now() - started });
  } catch (err) {
    parentPort.postMessage({ id: job.id, error: `${err.message} (line ${err.line}, col ${err.col})` });
  }
});
