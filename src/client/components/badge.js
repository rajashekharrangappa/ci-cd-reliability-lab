'use strict';

var dom = require('../lib/dom');
var format = require('../lib/format');

function statusBadge(status) {
  return dom.h('span', { className: 'badge badge--' + status }, format.statusLabel(status));
}

function priorityBadge(priority) {
  return dom.h('span', { className: 'badge badge--' + priority }, format.priorityLabel(priority));
}

module.exports = { statusBadge: statusBadge, priorityBadge: priorityBadge };
