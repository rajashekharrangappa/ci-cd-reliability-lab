'use strict';

const fs = require('fs');
const path = require('path');
const pkg = require('../../package.json');

function readBuildInfo(distDir) {
  try {
    return JSON.parse(fs.readFileSync(path.join(distDir, 'build-info.json'), 'utf8'));
  } catch {
    return null;
  }
}

module.exports = function registerHealth(router, { distDir, startedAt }) {
  router.get('/api/health', () => {
    const build = readBuildInfo(distDir);
    return {
      status: 'ok',
      service: pkg.name,
      version: pkg.version,
      uptimeSeconds: Math.round((Date.now() - startedAt) / 1000),
      client: build ? { version: build.version, commit: build.commit, buildId: build.buildId } : null,
    };
  });
};
