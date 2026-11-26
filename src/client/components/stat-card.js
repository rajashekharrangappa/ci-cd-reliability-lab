'use strict';

var dom = require('../lib/dom');
var sparkline = require('./sparkline');

function statCard(options) {
  return dom.h('div', { className: 'panel stat-card' + (options.alert ? ' stat-card--alert' : '') }, [
    dom.h('span', { className: 'stat-card__label' }, options.label),
    dom.h('span', { className: 'stat-card__value' }, String(options.value)),
    options.trend ? dom.h('div', { className: 'stat-card__trend' }, sparkline.sparkline(options.trend, { label: options.label + ' trend' })) : null,
  ]);
}

module.exports = { statCard: statCard };
