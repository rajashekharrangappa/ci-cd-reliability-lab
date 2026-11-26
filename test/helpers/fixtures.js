'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');

const ROOT = path.resolve(__dirname, '../..');

function tmpDir(prefix = 'fieldbook-test-') {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

/** Returns { relPath: sha256 } for every file below dir. */
function shaTree(dir) {
  const out = {};
  (function visit(d) {
    for (const entry of fs.readdirSync(d, { withFileTypes: true })) {
      const abs = path.join(d, entry.name);
      if (entry.isDirectory()) visit(abs);
      else out[path.relative(dir, abs).split(path.sep).join('/')] = crypto.createHash('sha256').update(fs.readFileSync(abs)).digest('hex');
    }
  })(dir);
  return Object.fromEntries(Object.entries(out).sort(([a], [b]) => (a < b ? -1 : 1)));
}

/** Copies the inputs the build reads into a scratch project root. */
function copyProject(dest) {
  for (const item of ['src', 'build.config.js', 'package.json']) {
    fs.cpSync(path.join(ROOT, item), path.join(dest, item), { recursive: true });
  }
  return dest;
}

/**
 * Loads the built client into a VM with a minimal browser-like global.
 * Script tags injected by the runtime are evaluated from distDir.
 */
function loadClient(distDir) {
  const html = fs.readFileSync(path.join(distDir, 'index.html'), 'utf8');
  const runtimeSrc = html.match(/<script src="\/([^"]+)"><\/script>/)[1];
  const loaded = [];
  const context = { console, setTimeout, clearTimeout, Promise };
  context.window = context;
  context.navigator = {};
  context.document = {
    readyState: 'loading',
    addEventListener() {},
    getElementById() { return null; },
    createElement(tag) { return { tagName: tag }; },
    head: {
      appendChild(el) {
        setImmediate(() => {
          const file = path.join(distDir, el.src.replace(/^\//, ''));
          if (!fs.existsSync(file)) return el.onerror();
          loaded.push(el.src);
          vm.runInContext(fs.readFileSync(file, 'utf8'), context, { filename: file });
          el.onload();
        });
      },
    },
  };
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(path.join(distDir, runtimeSrc), 'utf8'), context, { filename: runtimeSrc });
  return { context, fb: context.__fb, loaded };
}

module.exports = { ROOT, tmpDir, shaTree, copyProject, loadClient };
