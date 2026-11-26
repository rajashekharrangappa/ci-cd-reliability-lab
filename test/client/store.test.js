'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createStore } = require('../../src/client/lib/store');
const Emitter = require('../../src/client/vendor/emitter');

test('set merges patches and notifies subscribers with next/prev', () => {
  const store = createStore({ a: 1, b: 2 });
  const calls = [];
  store.subscribe((next, prev) => calls.push([next.a, prev.a]));
  store.set({ a: 5 });
  store.set((s) => ({ a: s.a + 1 }));
  assert.deepEqual(store.get(), { a: 6, b: 2 });
  assert.deepEqual(calls, [[5, 1], [6, 5]]);
});

test('select only fires when the selected key changes', () => {
  const store = createStore({ a: 1, b: 2 });
  const seen = [];
  const off = store.select('b', (value) => seen.push(value));
  store.set({ a: 3 });
  store.set({ b: 4 });
  off();
  store.set({ b: 5 });
  assert.deepEqual(seen, [4]);
});

test('Emitter.once unsubscribes after the first call', () => {
  const e = new Emitter();
  let n = 0;
  e.once('x', () => { n += 1; });
  e.emit('x');
  e.emit('x');
  assert.equal(n, 1);
  assert.equal(e.emit('x'), 0);
});
