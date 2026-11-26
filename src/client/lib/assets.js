'use strict';

/**
 * Resolves logical asset names (e.g. "images/logo.svg") to their published,
 * content-hashed URLs. The map is injected into the runtime at build time.
 */
function assetMap() {
  var fb = typeof window !== 'undefined' && window.__fb;
  return (fb && fb.assets) || {};
}

function assetUrl(name) {
  var map = assetMap();
  var publicPath = (typeof window !== 'undefined' && window.__fb && window.__fb.publicPath) || '/';
  return publicPath + (map[name] || 'assets/' + name);
}

function iconHref(id) {
  return assetUrl('icons.svg') + '#icon-' + id;
}

function icon(id, className) {
  return '<svg class="icon ' + (className || '') + '" aria-hidden="true"><use href="' + iconHref(id) + '"></use></svg>';
}

module.exports = { assetUrl: assetUrl, iconHref: iconHref, icon: icon };
