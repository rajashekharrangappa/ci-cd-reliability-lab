'use strict';

var dom = require('../lib/dom');
var format = require('../lib/format');
var apiModule = require('../lib/api');
var statCard = require('../components/stat-card');
var badge = require('../components/badge');
var table = require('../components/table');

function regionList(byRegion) {
  return dom.h('ul', { className: 'dashboard__regions' }, Object.keys(byRegion).sort().map(function (region) {
    return dom.h('li', null, [dom.h('span', null, region), dom.h('strong', null, String(byRegion[region]))]);
  }));
}

function mount(root, ctx) {
  var api = (ctx && ctx.api) || apiModule.api;
  dom.clear(root);
  root.appendChild(dom.h('p', { className: 'loading' }, 'Loading dashboard…'));

  return api.summary().then(function (summary) {
    dom.clear(root);
    var overdueTable = table.dataTable({
      columns: [
        { key: 'id', label: 'ID' },
        { key: 'title', label: 'Title' },
        { key: 'priority', label: 'Priority', render: function (r) { return badge.priorityBadge(r.priority); } },
        { key: 'dueAt', label: 'Due', render: function (r) { return format.relativeDue(r, summary.generatedAt); } },
      ],
      rows: summary.overdue,
      sortKey: 'dueAt',
    });

    dom.append(root, [
      dom.h('section', { className: 'dashboard__hero' }, [
        dom.h('h1', null, 'Dispatch overview'),
        dom.h('p', null, format.count(summary.totals.active, 'active work order') + ' across ' + format.count(summary.sitesWithActive, 'site')),
      ]),
      dom.h('div', { className: 'grid grid--stats' }, [
        statCard.statCard({ label: 'Open', value: summary.byStatus.open || 0, trend: summary.trend.created }),
        statCard.statCard({ label: 'In progress', value: (summary.byStatus.in_progress || 0) + (summary.byStatus.assigned || 0) }),
        statCard.statCard({ label: 'Overdue', value: summary.overdue.length, alert: summary.overdue.length > 0 }),
        statCard.statCard({ label: 'Completed (14d)', value: summary.trend.completed.reduce(function (a, b) { return a + b; }, 0), trend: summary.trend.completed }),
      ]),
      dom.h('div', { className: 'grid grid--two', style: 'margin-top:16px' }, [
        dom.h('section', { className: 'panel' }, [dom.h('h2', null, 'Overdue'), overdueTable.el]),
        dom.h('section', { className: 'panel' }, [
          dom.h('h2', null, 'Active by region'),
          regionList(summary.activeByRegion),
          dom.h('p', { className: 'muted' }, 'Median completion: ' + format.duration(summary.medianCompletionHours)),
        ]),
      ]),
    ]);
  });
}

module.exports = { mount: mount, title: 'Dashboard' };
