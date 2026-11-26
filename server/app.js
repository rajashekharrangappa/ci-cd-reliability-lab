'use strict';

const http = require('http');
const path = require('path');
const { Router } = require('./router');
const { WorkOrderStore } = require('./store/work-order-store');
const { createStaticHandler } = require('./static');
const { createLogger } = require('./lib/logger');
const { HttpError, payloadTooLarge, badRequest } = require('./lib/http-errors');

const MAX_BODY = 64 * 1024;

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY) {
        reject(payloadTooLarge());
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve(undefined);
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(badRequest('request body is not valid JSON'));
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, status, body) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(payload),
    'cache-control': 'no-store',
  });
  res.end(payload);
}

function createApp(options = {}) {
  const rootDir = options.rootDir || path.resolve(__dirname, '..');
  const distDir = path.resolve(rootDir, options.distDir || 'dist');
  const dataDir = path.resolve(rootDir, options.dataDir || 'data');
  const logger = options.logger || createLogger({ level: options.logLevel || 'info' });
  const store = options.store || WorkOrderStore.fromDirectory(dataDir, { now: options.now });
  const router = new Router();
  const startedAt = Date.now();

  require('./routes/health')(router, { distDir, startedAt });
  require('./routes/work-orders')(router, { store });
  require('./routes/technicians')(router, { store });
  require('./routes/metrics')(router, { store });

  const serveStatic = createStaticHandler({ distDir, staticMaxAge: options.staticMaxAge, immutableMaxAge: options.immutableMaxAge });

  async function handle(req, res) {
    const started = process.hrtime.bigint();
    const url = new URL(req.url, 'http://localhost');
    try {
      if (url.pathname.startsWith('/api/')) {
        const { handler, params } = router.match(req.method, url.pathname);
        const body = ['POST', 'PATCH', 'PUT'].includes(req.method) ? await readJsonBody(req) : undefined;
        const query = Object.fromEntries(url.searchParams.entries());
        const result = await handler({ req, params, query, body });
        if (result && typeof result === 'object' && 'status' in result && 'body' in result && Object.keys(result).length === 2) {
          sendJson(res, result.status, result.body);
        } else {
          sendJson(res, 200, result);
        }
      } else if (!['GET', 'HEAD'].includes(req.method) || !serveStatic(req, res, url.pathname)) {
        sendJson(res, 404, { error: 'not found' });
      }
    } catch (err) {
      if (err instanceof HttpError) {
        sendJson(res, err.status, { error: err.message, details: err.details });
      } else {
        logger.error('unhandled error', { err: err.stack, path: url.pathname });
        sendJson(res, 500, { error: 'internal error' });
      }
    } finally {
      const ms = Number(process.hrtime.bigint() - started) / 1e6;
      logger.debug('request', { method: req.method, path: url.pathname, status: res.statusCode, ms: Math.round(ms * 10) / 10 });
    }
  }

  const server = http.createServer((req, res) => {
    handle(req, res);
  });
  return { server, store, router, logger };
}

module.exports = { createApp };
