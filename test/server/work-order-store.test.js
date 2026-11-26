'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { WorkOrderStore, median } = require('../../server/store/work-order-store');
const { validateNewWorkOrder, validateTransition } = require('../../server/lib/validate');

const sites = [{ id: 'S-1', name: 'Depot', region: 'north' }];
const technicians = [{ id: 'T-1', name: 'A', region: 'north', skills: ['hvac'], shift: 'day' }];
const now = () => new Date('2026-11-10T00:00:00.000Z');

function store(orders) {
  return new WorkOrderStore({ workOrders: orders, technicians, sites, now });
}

function order(id, extra) {
  return { id, title: `Job ${id}`, category: 'hvac', siteId: 'S-1', priority: 'medium', status: 'open', technicianId: null, createdAt: '2026-11-01T00:00:00.000Z', dueAt: '2026-11-12T00:00:00.000Z', completedAt: null, estimateHours: 2, notes: '', ...extra };
}

test('median handles odd, even and empty inputs', () => {
  assert.equal(median([]), null);
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([4, 1, 2, 3]), 2.5);
});

test('list sorts ties by id for stable paging', () => {
  const s = store([order('WO-3'), order('WO-1'), order('WO-2')]);
  assert.deepEqual(s.list().items.map((o) => o.id), ['WO-1', 'WO-2', 'WO-3']);
});

test('dailySeries buckets timestamps into UTC days ending today', () => {
  const s = store([]);
  const series = s.dailySeries(
    [{ at: '2026-11-10T05:00:00Z' }, { at: '2026-11-09T23:59:00Z' }, { at: '2026-11-09T00:00:00Z' }, { at: '2026-10-01T00:00:00Z' }],
    'at', 3, now().getTime()
  );
  assert.deepEqual(series, [0, 2, 1]);
});

test('summary counts overdue active orders only', () => {
  const s = store([
    order('WO-1', { dueAt: '2026-11-09T00:00:00.000Z' }),
    order('WO-2', { dueAt: '2026-11-09T00:00:00.000Z', status: 'completed', completedAt: '2026-11-05T00:00:00.000Z' }),
    order('WO-3'),
  ]);
  const summary = s.summary();
  assert.deepEqual(summary.overdue.map((o) => o.id), ['WO-1']);
  assert.equal(summary.medianCompletionHours, 96);
  assert.deepEqual(summary.activeByRegion, { north: 2 });
});

test('reopening an assigned order clears the technician', () => {
  const s = store([order('WO-1', { status: 'assigned', technicianId: 'T-1' })]);
  const updated = s.update('WO-1', { status: 'open' });
  assert.equal(updated.technicianId, null);
});

test('validateNewWorkOrder applies defaults', () => {
  const r = validateNewWorkOrder({ title: 'Fix it', siteId: 'S-1', dueAt: '2026-11-12T00:00:00.000Z' }, { sites });
  assert.equal(r.ok, true);
  assert.equal(r.value.priority, 'medium');
  assert.equal(r.value.category, 'hvac');
  assert.equal(r.value.estimateHours, 2);
});

test('validateTransition rejects terminal-state changes', () => {
  const r = validateTransition({ status: 'completed', technicianId: 'T-1' }, { status: 'open' }, { technicians });
  assert.equal(r.ok, false);
  assert.match(r.errors.status, /cannot move/);
});
