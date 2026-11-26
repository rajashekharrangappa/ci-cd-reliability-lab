'use strict';

var dom = require('../lib/dom');
var assets = require('../lib/assets');

function emptyState(message, action) {
  return dom.h('div', { className: 'empty-state' }, [
    dom.h('img', { src: assets.assetUrl('images/empty-state.png'), alt: '' }),
    dom.h('p', null, message),
    action || null,
  ]);
}

module.exports = { emptyState: emptyState };
