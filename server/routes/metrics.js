'use strict';

module.exports = function registerMetrics(router, { store }) {
  router.get('/api/metrics/summary', () => store.summary());
};
