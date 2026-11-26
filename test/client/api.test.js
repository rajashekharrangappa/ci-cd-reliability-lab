'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createApi } = require('../../src/client/lib/api');

function fakeFetch(responses) {
  const calls = [];
  const fn = async (url, init) => {
    calls.push({ url, init });
    const next = responses.shift();
    return { ok: next.status < 400, status: next.status, text: async () => JSON.stringify(next.body) };
  };
  fn.calls = calls;
  return fn;
}

test('listWorkOrders serialises filters into the query string', async () => {
  const fetch = fakeFetch([{ status: 200, body: { items: [], total: 0 } }]);
  const api = createApi({ fetch });
  await api.listWorkOrders({ status: 'open', q: 'pump room', technician: '' });
  assert.equal(fetch.calls[0].url, '/api/work-orders?status=open&q=pump%20room');
  assert.equal(fetch.calls[0].init.method, 'GET');
});

test('updateStatus sends a JSON PATCH', async () => {
  const fetch = fakeFetch([{ status: 200, body: { id: 'WO-1', status: 'assigned' } }]);
  const api = createApi({ fetch, baseUrl: '/v1' });
  const res = await api.updateStatus('WO-1', 'assigned', 'T-101');
  assert.equal(res.status, 'assigned');
  assert.equal(fetch.calls[0].url, '/v1/work-orders/WO-1');
  assert.deepEqual(JSON.parse(fetch.calls[0].init.body), { status: 'assigned', technicianId: 'T-101' });
  assert.equal(fetch.calls[0].init.headers['content-type'], 'application/json');
});

test('error responses reject with ApiError carrying status and details', async () => {
  const fetch = fakeFetch([{ status: 400, body: { error: 'invalid work order', details: { title: 'too short' } } }]);
  const api = createApi({ fetch });
  await assert.rejects(api.createWorkOrder({}), (err) => {
    assert.equal(err.name, 'ApiError');
    assert.equal(err.status, 400);
    assert.deepEqual(err.details, { title: 'too short' });
    return true;
  });
});
