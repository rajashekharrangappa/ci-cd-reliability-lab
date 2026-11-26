'use strict';

module.exports = function registerWorkOrders(router, { store }) {
  router.get('/api/work-orders', ({ query }) => store.list(query));
  router.get('/api/work-orders/:id', ({ params }) => store.get(params.id));
  router.post('/api/work-orders', ({ body }) => ({ status: 201, body: store.create(body) }));
  router.patch('/api/work-orders/:id', ({ params, body }) => store.update(params.id, body));
};
