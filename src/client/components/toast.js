'use strict';

var dom = require('../lib/dom');

var DEFAULT_TIMEOUT = 4000;

function container() {
  return document.getElementById('toasts');
}

function show(message, options) {
  var opts = options || {};
  var root = container();
  if (!root) return null;
  var el = dom.h('div', { className: 'toast' + (opts.type ? ' toast--' + opts.type : ''), role: 'status' }, message);
  root.appendChild(el);
  setTimeout(function () {
    if (el.parentNode) el.parentNode.removeChild(el);
  }, opts.timeout || DEFAULT_TIMEOUT);
  return el;
}

module.exports = {
  show: show,
  success: function (msg) { return show(msg, { type: 'success' }); },
  error: function (msg) { return show(msg, { type: 'error', timeout: 7000 }); },
};
