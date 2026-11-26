'use strict';

var dom = require('../lib/dom');
var assets = require('../lib/assets');

var ITEMS = [
  { name: 'dashboard', label: 'Dashboard', icon: 'dashboard' },
  { name: 'work-orders', label: 'Work orders', icon: 'wrench' },
  { name: 'technicians', label: 'Technicians', icon: 'user' },
];

function renderNav(root, active) {
  dom.clear(root);
  ITEMS.forEach(function (item) {
    root.appendChild(dom.h('a', {
      href: '#/' + item.name,
      'aria-current': item.name === active ? 'page' : null,
      html: assets.icon(item.icon) + ' ' + dom.escapeHtml(item.label),
    }));
  });
}

module.exports = { renderNav: renderNav, ITEMS: ITEMS };
