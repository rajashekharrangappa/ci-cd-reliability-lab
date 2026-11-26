'use strict';

const os = require('os');

/**
 * Fieldbook web client build configuration.
 *
 * Paths are relative to the project root. Every option can be overridden
 * from the CLI (see scripts/build.js --help).
 */
module.exports = {
  srcDir: 'src',
  outDir: 'dist',

  // One chunk is emitted per entry. `app` is the bootstrap entry and is
  // loaded by the runtime on page load; page entries are loaded on demand
  // by the client router.
  entries: {
    app: 'client/app.js',
    dashboard: 'client/pages/dashboard.js',
    'work-orders': 'client/pages/work-orders.js',
    technicians: 'client/pages/technicians.js',
  },

  // Third-party code that is vendored into the repository. Everything under
  // this directory is emitted into a single long-lived `vendor` chunk.
  vendorDir: 'client/vendor',

  stylesDir: 'styles',
  assetsDir: 'assets',
  template: 'templates/index.html',

  publicPath: '/',
  hashLength: 10,

  minify: true,
  // Minification runs in a worker pool (see tools/build/minify-pool.js).
  workers: Math.max(2, os.cpus().length - 1),
  terser: {
    ecma: 2018,
    toplevel: true,
    compress: { passes: 2, pure_getters: true },
    mangle: true,
    format: { comments: false },
  },

  banner: true,
  serviceWorker: true,
};
