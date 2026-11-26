'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const format = require('../../src/client/lib/format');
const dates = require('../../src/client/lib/dates');

test('statusLabel and priorityLabel map known values and pass through unknown ones', () => {
  assert.equal(format.statusLabel('in_progress'), 'In progress');
  assert.equal(format.statusLabel('weird'), 'weird');
  assert.equal(format.priorityLabel('urgent'), 'Urgent');
});

test('shortDateTime formats in UTC', () => {
  assert.equal(format.shortDateTime('2026-11-26T04:05:00.000Z'), '26 Nov 04:05');
  assert.equal(format.shortDateTime(null), '—');
  assert.equal(format.shortDateTime('not a date'), '—');
});

test('duration picks a sensible unit', () => {
  assert.equal(format.duration(0.25), '15m');
  assert.equal(format.duration(5.26), '5.3h');
  assert.equal(format.duration(72), '3d');
  assert.equal(format.duration(-3), '3h');
  assert.equal(format.duration(undefined), '—');
});

test('relativeDue describes overdue and upcoming work', () => {
  const now = '2026-11-20T12:00:00.000Z';
  assert.equal(format.relativeDue({ status: 'open', dueAt: '2026-11-20T10:00:00.000Z' }, now), '2h overdue');
  assert.equal(format.relativeDue({ status: 'open', dueAt: '2026-11-23T12:00:00.000Z' }, now), 'in 3d');
  assert.equal(format.relativeDue({ status: 'completed', dueAt: '2026-11-19T12:00:00.000Z' }, now), '19 Nov');
});

test('count and percent', () => {
  assert.equal(format.count(1, 'site'), '1 site');
  assert.equal(format.count(3, 'site'), '3 sites');
  assert.equal(format.count(2, 'technician', 'crew'), '2 crew');
  assert.equal(format.percent(0.256, 1), '25.6%');
});

test('isOverdue ignores closed work orders', () => {
  const now = '2026-11-20T12:00:00.000Z';
  assert.equal(dates.isOverdue({ status: 'open', dueAt: '2026-11-19T00:00:00Z' }, now), true);
  assert.equal(dates.isOverdue({ status: 'completed', dueAt: '2026-11-19T00:00:00Z' }, now), false);
  assert.equal(dates.isOverdue({ status: 'open', dueAt: '2026-11-21T00:00:00Z' }, now), false);
});
