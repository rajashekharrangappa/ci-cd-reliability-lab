'use strict';

const fsp = require('fs/promises');
const path = require('path');
const { walk, comparePaths } = require('./fs-walk');

/**
 * Cascade layers: tokens/base first, then layout and components, then page
 * styles, then themes (which override everything above them).
 */
function layer(rel) {
  if (rel === 'base.css') return 0;
  if (rel.startsWith('themes/')) return 3;
  if (rel.startsWith('pages/')) return 2;
  return 1;
}

/** Sorts in place by cascade layer, then alphabetically by path within a layer. */
function orderStyles(sources) {
  return sources.sort((a, b) => layer(a.rel) - layer(b.rel) || comparePaths(a.rel, b.rel));
}

async function collectStyles(stylesDir) {
  const files = await walk(stylesDir, { include: (rel) => rel.endsWith('.css') });
  const sources = await Promise.all(
    files.map(async (file) => ({ rel: file.rel, css: await fsp.readFile(file.abs, 'utf8') }))
  );
  return orderStyles(sources);
}

/**
 * Rewrites url(...) references that point into src/assets to their
 * published, content-hashed locations.
 */
function rewriteUrls(css, fromRel, assetMap, publicPath) {
  return css.replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g, (match, quote, ref) => {
    if (/^(data:|https?:|\/\/|#)/.test(ref)) return match;
    const resolved = path.posix.normalize(path.posix.join('styles', path.posix.dirname(fromRel), ref));
    const key = resolved.replace(/^assets\//, '');
    const target = assetMap[key];
    if (!target) throw new Error(`styles/${fromRel}: unresolved asset reference "${ref}"`);
    return `url("${publicPath}${target}")`;
  });
}

function minifyCss(css) {
  return css
    .replace(/\/\*(?!!)[\s\S]*?\*\//g, '')
    .replace(/\s+/g, ' ')
    .replace(/\s*([{}:;,>])\s*/g, '$1')
    .replace(/;}/g, '}')
    .replace(/\(\s+/g, '(')
    .replace(/\s+\)/g, ')')
    .trim();
}

function bundleStyles(sources, { assetMap, publicPath = '/', minify = true }) {
  const parts = sources.map((s) => {
    const css = rewriteUrls(s.css, s.rel, assetMap, publicPath);
    return minify ? minifyCss(css) : `/* ${s.rel} */\n${css.trim()}\n`;
  });
  return parts.join(minify ? '' : '\n');
}

module.exports = { collectStyles, orderStyles, bundleStyles, minifyCss, rewriteUrls, layer };
