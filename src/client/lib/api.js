'use strict';

var qs = require('../vendor/query-string');

function ApiError(status, message, details) {
  var err = new Error(message);
  err.name = 'ApiError';
  err.status = status;
  err.details = details || null;
  return err;
}

function createApi(options) {
  var opts = options || {};
  var fetchImpl = opts.fetch || (typeof fetch !== 'undefined' ? fetch.bind(globalThis) : null);
  var base = opts.baseUrl || '/api';

  function request(method, path, body, query) {
    var url = base + path + (query ? '?' + qs.stringify(query) : '');
    var init = { method: method, headers: { accept: 'application/json' } };
    if (body !== undefined) {
      init.headers['content-type'] = 'application/json';
      init.body = JSON.stringify(body);
    }
    return fetchImpl(url, init).then(function (res) {
      return res.text().then(function (text) {
        var data = text ? JSON.parse(text) : null;
        if (!res.ok) {
          throw ApiError(res.status, (data && data.error) || 'Request failed (' + res.status + ')', data && data.details);
        }
        return data;
      });
    });
  }

  return {
    health: function () { return request('GET', '/health'); },
    listWorkOrders: function (filters) { return request('GET', '/work-orders', undefined, filters); },
    getWorkOrder: function (id) { return request('GET', '/work-orders/' + encodeURIComponent(id)); },
    createWorkOrder: function (payload) { return request('POST', '/work-orders', payload); },
    updateStatus: function (id, status, technicianId) {
      var body = { status: status };
      if (technicianId) body.technicianId = technicianId;
      return request('PATCH', '/work-orders/' + encodeURIComponent(id), body);
    },
    listTechnicians: function () { return request('GET', '/technicians'); },
    listSites: function () { return request('GET', '/sites'); },
    summary: function () { return request('GET', '/metrics/summary'); },
  };
}

module.exports = { createApi: createApi, ApiError: ApiError, api: createApi() };
