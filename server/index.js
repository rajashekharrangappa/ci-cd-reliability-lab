'use strict';

const path = require('path');
const config = require('../config/default.json');
const { createApp } = require('./app');
const { createLogger } = require('./lib/logger');

const logger = createLogger({ level: process.env.LOG_LEVEL || config.logLevel });
const port = Number(process.env.PORT || config.port);
const host = process.env.HOST || config.host;

const { server } = createApp({
  rootDir: path.resolve(__dirname, '..'),
  distDir: process.env.DIST_DIR || config.distDir,
  dataDir: config.dataDir,
  staticMaxAge: config.staticMaxAge,
  immutableMaxAge: config.immutableMaxAge,
  logger,
});

server.listen(port, host, () => {
  logger.info('fieldbook listening', { url: `http://${host}:${port}` });
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    logger.info('shutting down', { signal });
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(1), 5000).unref();
  });
}
