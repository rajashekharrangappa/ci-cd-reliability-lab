'use strict';

var dom = require('../lib/dom');
var format = require('../lib/format');
var dates = require('../lib/dates');
var apiModule = require('../lib/api');
var storeModule = require('../lib/store');
var badge = require('../components/badge');
var table = require('../components/table');
var filtersModule = require('../components/filters');
var modal = require('../components/modal');
var toast = require('../components/toast');
var emptyState = require('../components/empty-state');
var assets = require('../lib/assets');

var NEXT_STATUS = {
  open: ['assigned', 'cancelled'],
  assigned: ['in_progress', 'cancelled'],
  in_progress: ['completed'],
  completed: [],
  cancelled: [],
};

function actionsFor(order, onAction) {
  return dom.h('div', { className: 'work-orders__actions' }, (NEXT_STATUS[order.status] || []).map(function (next) {
    return dom.h('button', { type: 'button', onclick: function () { onAction(order, next); } }, format.statusLabel(next));
  }));
}

function mount(root, ctx) {
  var api = (ctx && ctx.api) || apiModule.api;
  var store = storeModule.appStore;
  var route = (ctx && ctx.route) || { params: {} };
  var filters = filtersModule.normalizeFilters(Object.assign({}, store.get().workOrderFilters, route.params));
  var sitesById = {};
  store.get().sites.forEach(function (s) { sitesById[s.id] = s; });
  var listEl = dom.h('div');
  var grid;
  var bar;
  var requestSeq = 0;

  function refresh() {
    var seq = ++requestSeq;
    return api.listWorkOrders(filters).then(function (result) {
      if (seq !== requestSeq) return;
      bar.setCount(result.items.length, result.total);
      if (!result.items.length) {
        dom.clear(listEl).appendChild(emptyState.emptyState('No work orders match these filters.'));
        grid = null;
        return;
      }
      if (!grid) {
        grid = table.dataTable({
          columns: [
            { key: 'id', label: 'ID' },
            { key: 'title', label: 'Title', render: function (r) {
              var site = sitesById[r.siteId];
              return [r.title, dom.h('span', { className: 'work-orders__site' }, site ? site.name : r.siteId)];
            } },
            { key: 'priority', label: 'Priority', render: function (r) { return badge.priorityBadge(r.priority); } },
            { key: 'status', label: 'Status', render: function (r) { return badge.statusBadge(r.status); } },
            { key: 'dueAt', label: 'Due', render: function (r) { return format.relativeDue(r); } },
            { key: 'actions', label: '', sortable: false, render: function (r) { return actionsFor(r, onAction); } },
          ],
          rows: result.items,
          sortKey: 'dueAt',
          rowClass: function (r) { return dates.isOverdue(r) ? 'row--overdue' : null; },
        });
        dom.clear(listEl).appendChild(grid.el);
      } else {
        grid.setRows(result.items);
      }
    }).catch(function (err) {
      toast.error(err.message);
    });
  }

  function onAction(order, next) {
    var technicianId = order.technicianId;
    var step = Promise.resolve(technicianId);
    if (next === 'assigned' && !technicianId) {
      step = modal.openForm({
        title: 'Assign ' + order.id,
        submitLabel: 'Assign',
        fields: [{
          name: 'technicianId', label: 'Technician', required: true,
          options: store.get().technicians.map(function (t) { return { value: t.id, label: t.name + ' (' + t.region + ')' }; }),
        }],
      }).then(function (values) { return values && values.technicianId; });
    }
    return step.then(function (techId) {
      if (next === 'assigned' && !techId) return null;
      return api.updateStatus(order.id, next, techId).then(function (updated) {
        toast.success(updated.id + ' → ' + format.statusLabel(updated.status));
        return refresh();
      });
    }).catch(function (err) { toast.error(err.message); });
  }

  function onCreate() {
    return modal.openForm({
      title: 'New work order',
      submitLabel: 'Create',
      fields: [
        { name: 'title', label: 'Title', required: true },
        { name: 'siteId', label: 'Site', required: true, options: store.get().sites.map(function (s) { return { value: s.id, label: s.name }; }) },
        { name: 'category', label: 'Category', options: ['hvac', 'plumbing', 'electrical', 'controls', 'refrigeration'].map(function (c) { return { value: c, label: c }; }) },
        { name: 'priority', label: 'Priority', value: 'medium', options: Object.keys(format.PRIORITY_LABELS).map(function (p) { return { value: p, label: format.PRIORITY_LABELS[p] }; }) },
        { name: 'dueAt', label: 'Due', type: 'datetime-local', required: true },
        { name: 'notes', label: 'Notes', multiline: true },
      ],
    }).then(function (values) {
      if (!values) return null;
      values.dueAt = new Date(values.dueAt).toISOString();
      return api.createWorkOrder(values).then(function (created) {
        toast.success('Created ' + created.id);
        return refresh();
      });
    }).catch(function (err) { toast.error(err.message); });
  }

  bar = filtersModule.filterBar({
    value: filters,
    technicians: store.get().technicians,
    onChange: function (next) {
      filters = next;
      store.set({ workOrderFilters: next });
      refresh();
    },
  });

  dom.clear(root);
  dom.append(root, [
    dom.h('div', { className: 'page-header' }, [
      dom.h('h1', null, 'Work orders'),
      dom.h('button', { type: 'button', className: 'primary', onclick: onCreate, html: assets.icon('plus') + ' New work order' }),
    ]),
    dom.h('section', { className: 'panel' }, [bar.el, listEl]),
  ]);
  return refresh();
}

module.exports = { mount: mount, title: 'Work orders', NEXT_STATUS: NEXT_STATUS };
