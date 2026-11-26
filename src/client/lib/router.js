'use strict';

var qs = require('../vendor/query-string');

var DEFAULT_ROUTE = 'dashboard';

/** Parses "#/work-orders?status=open" into { name, params }. */
function parseHash(hash) {
  var raw = String(hash || '').replace(/^#\/?/, '');
  var q = raw.indexOf('?');
  var path = q === -1 ? raw : raw.slice(0, q);
  var query = q === -1 ? '' : raw.slice(q + 1);
  var segments = path.split('/').filter(Boolean);
  return {
    name: segments[0] || DEFAULT_ROUTE,
    id: segments[1] || null,
    params: qs.parse(query),
  };
}

function buildHash(name, params, id) {
  var query = qs.stringify(params || {});
  return '#/' + name + (id ? '/' + encodeURIComponent(id) : '') + (query ? '?' + query : '');
}

function createRouter(options) {
  var routes = options.routes;
  var onChange = options.onChange;
  var win = options.window || window;
  var current = null;

  function resolve() {
    var route = parseHash(win.location.hash);
    if (routes.indexOf(route.name) === -1) {
      route = { name: DEFAULT_ROUTE, id: null, params: {} };
    }
    current = route;
    onChange(route);
  }

  return {
    start: function () {
      win.addEventListener('hashchange', resolve);
      resolve();
    },
    stop: function () {
      win.removeEventListener('hashchange', resolve);
    },
    navigate: function (name, params, id) {
      win.location.hash = buildHash(name, params, id);
    },
    current: function () {
      return current;
    },
  };
}

module.exports = { parseHash: parseHash, buildHash: buildHash, createRouter: createRouter, DEFAULT_ROUTE: DEFAULT_ROUTE };
