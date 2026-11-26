'use strict';

const fs = require('fs');
const path = require('path');
const mime = require('mime-types');

// Content-hashed files: name.<hex>.ext
const HASHED = /\.[0-9a-f]{8,}\.[a-z0-9]+$/i;

function createStaticHandler({ distDir, staticMaxAge = 300, immutableMaxAge = 31536000 }) {
  const root = path.resolve(distDir);

  return function serveStatic(req, res, pathname) {
    let rel = decodeURIComponent(pathname);
    if (rel === '/' || rel === '') rel = '/index.html';
    const abs = path.resolve(root, '.' + rel);
    if (!abs.startsWith(root + path.sep)) return false;

    let stat;
    try {
      stat = fs.statSync(abs);
    } catch {
      return false;
    }
    if (!stat.isFile()) return false;

    const type = mime.contentType(path.extname(abs)) || 'application/octet-stream';
    const cache = HASHED.test(abs)
      ? `public, max-age=${immutableMaxAge}, immutable`
      : rel === '/sw.js' || rel === '/index.html'
        ? 'no-cache'
        : `public, max-age=${staticMaxAge}`;

    res.writeHead(200, {
      'content-type': type,
      'content-length': stat.size,
      'cache-control': cache,
      'x-content-type-options': 'nosniff',
    });
    if (req.method === 'HEAD') {
      res.end();
    } else {
      fs.createReadStream(abs).pipe(res);
    }
    return true;
  };
}

module.exports = { createStaticHandler };
