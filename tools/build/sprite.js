'use strict';

const path = require('path');
const { comparePaths } = require('./fs-walk');

function symbolFromSvg(rel, source) {
  const id = `icon-${path.posix.basename(rel, '.svg')}`;
  const viewBox = (source.match(/viewBox="([^"]+)"/) || [])[1] || '0 0 24 24';
  const attrs = ['fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin']
    .map((name) => {
      const m = source.match(new RegExp(`\\s${name}="([^"]+)"`));
      return m ? ` ${name}="${m[1]}"` : '';
    })
    .join('');
  const inner = source.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '').trim();
  return `<symbol id="${id}" viewBox="${viewBox}"${attrs}>${inner}</symbol>`;
}

/**
 * Combines individual icon SVGs into a single <symbol> sprite. Symbols are
 * emitted in path order regardless of the order of `iconAssets`.
 */
function buildSprite(iconAssets) {
  const symbols = iconAssets
    .slice()
    .sort((a, b) => comparePaths(a.rel, b.rel))
    .map((asset) => symbolFromSvg(asset.rel, asset.content.toString('utf8')));
  return `<svg xmlns="http://www.w3.org/2000/svg" style="display:none">\n${symbols.join('\n')}\n</svg>\n`;
}

module.exports = { buildSprite, symbolFromSvg };
