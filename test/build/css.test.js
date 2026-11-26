'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { minifyCss, rewriteUrls, layer } = require('../../tools/build/css');
const { buildSprite, symbolFromSvg } = require('../../tools/build/sprite');
const { hashedName, contentHash } = require('../../tools/build/hash');

test('minifyCss strips comments and whitespace but keeps /*! banners */', () => {
  const out = minifyCss('/*! keep */\n/* drop */\n.a  >  .b {\n  color : red ;\n  margin: 0 auto;\n}\n');
  assert.equal(out, '/*! keep */ .a>.b{color:red;margin:0 auto}');
});

test('rewriteUrls maps relative asset references to hashed paths', () => {
  const css = '.x{background:url("../../assets/images/a.png")} .y{background:url(data:image/png;base64,AAA)}';
  const out = rewriteUrls(css, 'pages/x.css', { 'images/a.png': 'assets/images/a.123.png' }, '/');
  assert.equal(out, '.x{background:url("/assets/images/a.123.png")} .y{background:url(data:image/png;base64,AAA)}');
  assert.throws(() => rewriteUrls('.z{background:url(nope.png)}', 'base.css', {}, '/'), /unresolved asset reference/);
});

test('layer orders base, components, pages, themes', () => {
  assert.deepEqual(['themes/dark.css', 'pages/a.css', 'layout.css', 'base.css'].map(layer), [3, 2, 1, 0]);
});

test('symbolFromSvg converts an icon into a <symbol>', () => {
  const sym = symbolFromSvg('icons/check.svg', '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor"><polyline points="1 2"/></svg>');
  assert.equal(sym, '<symbol id="icon-check" viewBox="0 0 24 24" fill="none" stroke="currentColor"><polyline points="1 2"/></symbol>');
  const sprite = buildSprite([{ rel: 'icons/a.svg', content: Buffer.from('<svg viewBox="0 0 1 1"><g/></svg>') }]);
  assert.match(sprite, /^<svg xmlns="http:\/\/www.w3.org\/2000\/svg" style="display:none">\n<symbol id="icon-a"/);
});

test('hashedName inserts the hash before the extension', () => {
  assert.equal(hashedName('images/logo.svg', 'abc'), 'images/logo.abc.svg');
  assert.equal(contentHash('x', 8).length, 8);
});
