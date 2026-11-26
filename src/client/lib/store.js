'use strict';

var Emitter = require('../vendor/emitter');

/**
 * Small observable state container shared between the shell and pages.
 * State is replaced immutably; subscribers receive (next, prev).
 */
function createStore(initial) {
  var state = Object.assign({}, initial);
  var emitter = new Emitter();

  return {
    get: function () {
      return state;
    },
    set: function (patch) {
      var prev = state;
      var update = typeof patch === 'function' ? patch(prev) : patch;
      state = Object.assign({}, prev, update);
      emitter.emit('change', state, prev);
      return state;
    },
    select: function (key, handler) {
      return emitter.on('change', function (next, prev) {
        if (next[key] !== prev[key]) handler(next[key], prev[key]);
      });
    },
    subscribe: function (handler) {
      return emitter.on('change', handler);
    },
  };
}

// Application-wide singleton.
var appStore = createStore({
  route: null,
  technicians: [],
  sites: [],
  workOrderFilters: { status: '', priority: '', technician: '', q: '' },
  lastError: null,
});

module.exports = { createStore: createStore, appStore: appStore };
