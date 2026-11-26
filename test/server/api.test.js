'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { createApp } = require('../../server/app');
const { createLogger } = require('../../server/lib/logger');
const { ROOT, tmpDir } = require('../helpers/fixtures');

const NOW = new Date('2026-11-20T12:00:00.000Z');

async function startServer(t, options = {}) {
  const distDir = options.distDir || tmpDir();
  const { server } = createApp({
    rootDir: ROOT,
    distDir,
    now: () => NOW,
    logger: createLogger({ level: 'silent' }),
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}`;
  const request = async (method, url, body) => {
    const res = await fetch(base + url, {
      method,
      headers: body ? { 'content-type': 'application/json' } : {},
      body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
    });
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch { json = null; }
    return { status: res.status, headers: res.headers, json, text };
  };
  return { base, request, distDir };
}

test('GET /api/health reports service status', async (t) => {
  const { request } = await startServer(t);
  const res = await request('GET', '/api/health');
  assert.equal(res.status, 200);
  assert.equal(res.json.status, 'ok');
  assert.equal(res.json.service, 'fieldbook');
  assert.equal(res.json.client, null);
});

test('GET /api/health includes client build identity when dist has build-info', async (t) => {
  const distDir = tmpDir();
  fs.writeFileSync(path.join(distDir, 'build-info.json'), JSON.stringify({ version: '9.9.9', commit: 'abc', buildId: 'b-1' }));
  const { request } = await startServer(t, { distDir });
  const res = await request('GET', '/api/health');
  assert.deepEqual(res.json.client, { version: '9.9.9', commit: 'abc', buildId: 'b-1' });
});

test('GET /api/work-orders filters by status and priority', async (t) => {
  const { request } = await startServer(t);
  const all = await request('GET', '/api/work-orders?pageSize=200');
  assert.equal(all.status, 200);
  assert.equal(all.json.total, 36);

  const open = await request('GET', '/api/work-orders?status=open&pageSize=200');
  assert.ok(open.json.items.length > 0);
  assert.ok(open.json.items.every((o) => o.status === 'open'));

  const urgentOpen = await request('GET', '/api/work-orders?status=open&priority=urgent&pageSize=200');
  assert.ok(urgentOpen.json.items.every((o) => o.status === 'open' && o.priority === 'urgent'));
});

test('GET /api/work-orders searches title, id and site name', async (t) => {
  const { request } = await startServer(t);
  const byId = await request('GET', '/api/work-orders?q=wo-2001');
  assert.deepEqual(byId.json.items.map((o) => o.id), ['WO-2001']);
  const bySite = await request('GET', '/api/work-orders?q=library&pageSize=200');
  assert.ok(bySite.json.items.length > 0);
  assert.ok(bySite.json.items.every((o) => o.siteId === 'S-03'));
});

test('GET /api/work-orders paginates and sorts by due date', async (t) => {
  const { request } = await startServer(t);
  const page1 = await request('GET', '/api/work-orders?pageSize=10&page=1');
  const page2 = await request('GET', '/api/work-orders?pageSize=10&page=2');
  assert.equal(page1.json.items.length, 10);
  assert.equal(page2.json.page, 2);
  const due = [...page1.json.items, ...page2.json.items].map((o) => Date.parse(o.dueAt));
  assert.deepEqual(due, [...due].sort((a, b) => a - b));
  const bad = await request('GET', '/api/work-orders?sort=colour');
  assert.equal(bad.status, 400);
});

test('GET /api/work-orders/:id returns 404 for unknown ids', async (t) => {
  const { request } = await startServer(t);
  assert.equal((await request('GET', '/api/work-orders/WO-2001')).json.id, 'WO-2001');
  const missing = await request('GET', '/api/work-orders/WO-1');
  assert.equal(missing.status, 404);
  assert.match(missing.json.error, /not found/);
});

test('POST /api/work-orders validates and creates', async (t) => {
  const { request } = await startServer(t);
  const invalid = await request('POST', '/api/work-orders', { title: 'x', siteId: 'S-99' });
  assert.equal(invalid.status, 400);
  assert.ok(invalid.json.details.title);
  assert.ok(invalid.json.details.siteId);
  assert.ok(invalid.json.details.dueAt);

  const malformed = await request('POST', '/api/work-orders', '{not json');
  assert.equal(malformed.status, 400);

  const created = await request('POST', '/api/work-orders', {
    title: 'Generator load test', siteId: 'S-08', category: 'electrical', priority: 'high', dueAt: '2026-11-22T09:00:00.000Z',
  });
  assert.equal(created.status, 201);
  assert.equal(created.json.id, 'WO-2037');
  assert.equal(created.json.status, 'open');
  assert.equal(created.json.createdAt, NOW.toISOString());
});

test('PATCH /api/work-orders/:id enforces the status workflow', async (t) => {
  const { request } = await startServer(t);
  const created = await request('POST', '/api/work-orders', { title: 'Check gauges', siteId: 'S-01', dueAt: '2026-11-22T09:00:00.000Z' });
  const id = created.json.id;

  const skip = await request('PATCH', `/api/work-orders/${id}`, { status: 'completed' });
  assert.equal(skip.status, 409);

  const noTech = await request('PATCH', `/api/work-orders/${id}`, { status: 'assigned' });
  assert.equal(noTech.status, 400);
  assert.ok(noTech.json.details.technicianId);

  const assigned = await request('PATCH', `/api/work-orders/${id}`, { status: 'assigned', technicianId: 'T-102' });
  assert.equal(assigned.status, 200);
  assert.equal(assigned.json.technicianId, 'T-102');

  await request('PATCH', `/api/work-orders/${id}`, { status: 'in_progress' });
  const done = await request('PATCH', `/api/work-orders/${id}`, { status: 'completed' });
  assert.equal(done.json.status, 'completed');
  assert.equal(done.json.completedAt, NOW.toISOString());
});

test('GET /api/technicians includes workload', async (t) => {
  const { request } = await startServer(t);
  const res = await request('GET', '/api/technicians');
  assert.equal(res.json.length, 6);
  for (const tech of res.json) {
    assert.equal(typeof tech.workload.active, 'number');
    assert.equal(tech.workload.completedTrend.length, 14);
  }
  const one = await request('GET', '/api/technicians/T-101');
  assert.ok(Array.isArray(one.json.workOrders));
  assert.equal((await request('GET', '/api/technicians/T-999')).status, 404);
});

test('GET /api/metrics/summary aggregates counts and trends', async (t) => {
  const { request } = await startServer(t);
  const { json } = await request('GET', '/api/metrics/summary');
  assert.equal(json.generatedAt, NOW.toISOString());
  const statusTotal = Object.values(json.byStatus).reduce((a, b) => a + b, 0);
  assert.equal(statusTotal, json.totals.all);
  assert.equal(json.trend.created.length, 14);
  assert.ok(json.overdue.every((o) => Date.parse(o.dueAt) < NOW.getTime()));
  assert.equal(typeof json.medianCompletionHours, 'number');
});

test('unknown API routes and methods return JSON errors', async (t) => {
  const { request } = await startServer(t);
  assert.equal((await request('GET', '/api/nope')).status, 404);
  assert.equal((await request('DELETE', '/api/work-orders/WO-2001')).status, 405);
});

test('static files are served from dist with cache headers', async (t) => {
  const distDir = tmpDir();
  fs.mkdirSync(path.join(distDir, 'js'));
  fs.writeFileSync(path.join(distDir, 'index.html'), '<!doctype html><title>t</title>');
  fs.writeFileSync(path.join(distDir, 'js', 'app.0123456789.js'), 'console.log(1)');
  const { request } = await startServer(t, { distDir });

  const index = await request('GET', '/');
  assert.equal(index.status, 200);
  assert.match(index.headers.get('content-type'), /text\/html/);
  assert.equal(index.headers.get('cache-control'), 'no-cache');

  const js = await request('GET', '/js/app.0123456789.js');
  assert.match(js.headers.get('content-type'), /javascript/);
  assert.match(js.headers.get('cache-control'), /immutable/);

  assert.equal((await request('GET', '/../package.json')).status, 404);
  assert.equal((await request('GET', '/missing.css')).status, 404);
});
