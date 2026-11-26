'use strict';

const { notFound } = require('../lib/http-errors');

module.exports = function registerTechnicians(router, { store }) {
  router.get('/api/technicians', () => store.techniciansWithWorkload());
  router.get('/api/technicians/:id', ({ params }) => {
    const tech = store.techniciansWithWorkload().find((t) => t.id === params.id);
    if (!tech) throw notFound(`technician ${params.id} not found`);
    return { ...tech, workOrders: store.list({ technician: tech.id, pageSize: 200 }).items };
  });
  router.get('/api/sites', () => store.sites);
};
