'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { parseHash, buildHash, createRouter } = require('../../src/client/lib/router');
const qs = require('../../src/client/vendor/query-string');

test('parseHash extracts route name, id and params', () => {
  assert.deepEqual(parseHash(''), { name: 'dashboard', id: null, params: {} });
  assert.deepEqual(parseHash('#/work-orders?status=open&q=pump%20room'), { name: 'work-orders', id: null, params: { status: 'open', q: 'pump room' } });
  assert.deepEqual(parseHash('#/work-orders/WO-2001'), { name: 'work-orders', id: 'WO-2001', params: {} });
});

test('buildHash round-trips through parseHash', () => {
  const hash = buildHash('work-orders', { status: 'assigned', technician: 'T-101', q: '' }, null);
  assert.equal(hash, '#/work-orders?status=assigned&technician=T-101');
  assert.deepEqual(parseHash(hash).params, { status: 'assigned', technician: 'T-101' });
});

test('query-string handles repeated keys and empty values', () => {
  assert.deepEqual(qs.parse('?a=1&a=2&b='), { a: ['1', '2'], b: '' });
  assert.equal(qs.stringify({ a: ['1', '2'], b: null, c: 'x y' }), 'a=1&a=2&c=x%20y');
});

test('createRouter falls back to the default route for unknown names', () => {
  const listeners = {};
  const fakeWindow = {
    location: { hash: '#/nowhere' },
    addEventListener: (name, fn) => { listeners[name] = fn; },
    removeEventListener: (name) => { delete listeners[name]; },
  };
  const seen = [];
  const router = createRouter({ routes: ['dashboard', 'technicians'], onChange: (r) => seen.push(r.name), window: fakeWindow });
  router.start();
  fakeWindow.location.hash = '#/technicians';
  listeners.hashchange();
  router.navigate('dashboard', { range: '7d' });
  assert.equal(fakeWindow.location.hash, '#/dashboard?range=7d');
  router.stop();
  assert.deepEqual(seen, ['dashboard', 'technicians']);
  assert.equal(listeners.hashchange, undefined);
});
