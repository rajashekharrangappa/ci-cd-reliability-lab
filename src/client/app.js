'use strict';

/**
 * Shell bootstrap. Loaded by the runtime on page load; page chunks are
 * fetched on demand through window.__fb.load(<entry>).
 */
var routerModule = require('./lib/router');
var apiModule = require('./lib/api');
var storeModule = require('./lib/store');
var dom = require('./lib/dom');
var nav = require('./components/nav');
var toast = require('./components/toast');

var ROUTES = ['dashboard', 'work-orders', 'technicians'];
var store = storeModule.appStore;
var api = apiModule.api;
var navigationSeq = 0;

function renderError(view, err) {
  dom.clear(view).appendChild(dom.h('div', { className: 'panel' }, [
    dom.h('h1', null, 'Something went wrong'),
    dom.h('p', { className: 'muted' }, err && err.message ? err.message : String(err)),
  ]));
}

function onRoute(route) {
  var seq = ++navigationSeq;
  var view = document.getElementById('view');
  store.set({ route: route });
  nav.renderNav(document.getElementById('nav'), route.name);

  return window.__fb.load(route.name).then(function (page) {
    if (seq !== navigationSeq) return null;
    document.title = page.title + ' · Fieldbook';
    return page.mount(view, { api: api, route: route, store: store });
  }).catch(function (err) {
    if (seq !== navigationSeq) return;
    store.set({ lastError: err });
    renderError(view, err);
    toast.error('Could not load ' + route.name);
  });
}

function loadReferenceData() {
  return Promise.all([api.listTechnicians(), api.listSites()]).then(function (results) {
    store.set({ technicians: results[0], sites: results[1] });
  }).catch(function () {
    toast.error('Reference data unavailable; some filters are disabled.');
  });
}

function start() {
  var router = routerModule.createRouter({ routes: ROUTES, onChange: onRoute });
  return loadReferenceData().then(function () {
    router.start();
    if ('serviceWorker' in navigator && location.protocol !== 'file:') {
      navigator.serviceWorker.register('/sw.js').catch(function () { /* optional */ });
    }
    return router;
  });
}

if (typeof document !== 'undefined' && document.readyState !== 'loading') {
  start();
} else if (typeof document !== 'undefined') {
  document.addEventListener('DOMContentLoaded', start);
}

module.exports = { start: start, ROUTES: ROUTES };
