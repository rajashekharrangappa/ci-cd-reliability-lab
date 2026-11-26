'use strict';

var dom = require('../lib/dom');
var format = require('../lib/format');
var apiModule = require('../lib/api');
var sparkline = require('../components/sparkline');
var badge = require('../components/badge');
var emptyState = require('../components/empty-state');
var table = require('../components/table');

function technicianCard(tech) {
  return dom.h('article', { className: 'panel technician' }, [
    dom.h('div', { className: 'technician__avatar', 'aria-hidden': 'true' }),
    dom.h('div', null, [
      dom.h('p', { className: 'technician__name' }, tech.name),
      dom.h('p', { className: 'technician__meta' }, tech.region + ' · ' + tech.shift + ' shift · ' + tech.skills.join(', ')),
      dom.h('p', { className: 'technician__load' }, [
        format.count(tech.workload.active, 'active job') + ' · ' + format.duration(tech.workload.estimatedHours) + ' booked ',
        tech.workload.urgent ? badge.priorityBadge('urgent') : null,
      ]),
      sparkline.sparkline(tech.workload.completedTrend, { label: tech.name + ' completions' }),
    ]),
  ]);
}

function mount(root, ctx) {
  var api = (ctx && ctx.api) || apiModule.api;
  dom.clear(root);
  root.appendChild(dom.h('p', { className: 'loading' }, 'Loading technicians…'));
  return api.listTechnicians().then(function (techs) {
    dom.clear(root);
    root.appendChild(dom.h('div', { className: 'page-header' }, dom.h('h1', null, 'Technicians')));
    if (!techs.length) {
      root.appendChild(emptyState.emptyState('No technicians are rostered.'));
      return;
    }
    root.appendChild(dom.h('div', { className: 'technicians' }, techs.map(technicianCard)));
    var summary = table.dataTable({
      columns: [
        { key: 'name', label: 'Name' },
        { key: 'region', label: 'Region' },
        { key: 'active', label: 'Active', numeric: true, render: function (t) { return String(t.workload.active); }, sortValue: function (t) { return t.workload.active; } },
        { key: 'hours', label: 'Booked', numeric: true, render: function (t) { return format.duration(t.workload.estimatedHours); }, sortValue: function (t) { return t.workload.estimatedHours; } },
      ],
      rows: techs,
      sortKey: 'name',
    });
    root.appendChild(dom.h('section', { className: 'panel', style: 'margin-top:16px' }, [dom.h('h2', null, 'Workload'), summary.el]));
  });
}

module.exports = { mount: mount, title: 'Technicians' };
