'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { sortRows, compareValues } = require('../../src/client/components/table');
const { sparklinePath } = require('../../src/client/components/sparkline');
const { normalizeFilters, activeFilterCount } = require('../../src/client/components/filters');
const { NEXT_STATUS } = require('../../src/client/pages/work-orders');
const { TRANSITIONS } = require('../../server/lib/validate');

test('sortRows is stable and honours direction', () => {
  const rows = [{ k: 2, n: 'a' }, { k: 1, n: 'b' }, { k: 2, n: 'c' }, { k: null, n: 'd' }];
  const col = { key: 'k' };
  assert.deepEqual(sortRows(rows, col, 'ascending').map((r) => r.n), ['b', 'a', 'c', 'd']);
  assert.deepEqual(sortRows(rows, col, 'descending').map((r) => r.n), ['d', 'a', 'c', 'b']);
  assert.equal(compareValues('a', 'b') < 0, true);
});

test('sparklinePath scales values into the viewport', () => {
  const { line, area } = sparklinePath([0, 5, 10], 100, 20);
  assert.equal(line, 'M0 19 L50 10 L100 1');
  assert.match(area, /Z$/);
  assert.deepEqual(sparklinePath([], 10, 10), { line: '', area: '' });
});

test('normalizeFilters drops unknown status/priority values', () => {
  assert.deepEqual(normalizeFilters({ status: 'bogus', priority: 'high', q: ['  pump ', 'x'] }), { status: '', priority: 'high', technician: '', q: 'pump' });
  assert.equal(activeFilterCount({ status: 'open', priority: '', technician: 'T-1', q: '' }), 2);
});

test('client status actions are a subset of server-allowed transitions', () => {
  for (const [from, nexts] of Object.entries(NEXT_STATUS)) {
    for (const to of nexts) assert.ok(TRANSITIONS[from].includes(to), `${from} -> ${to}`);
  }
});
