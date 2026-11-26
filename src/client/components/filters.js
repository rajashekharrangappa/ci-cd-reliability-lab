'use strict';

var dom = require('../lib/dom');
var format = require('../lib/format');

var EMPTY = { status: '', priority: '', technician: '', q: '' };

/** Normalises filter state coming from the URL or the form. */
function normalizeFilters(input) {
  var src = input || {};
  var out = {};
  Object.keys(EMPTY).forEach(function (key) {
    var value = src[key];
    if (Array.isArray(value)) value = value[0];
    out[key] = value ? String(value).trim() : '';
  });
  if (out.status && !format.STATUS_LABELS[out.status]) out.status = '';
  if (out.priority && !format.PRIORITY_LABELS[out.priority]) out.priority = '';
  return out;
}

function activeFilterCount(filters) {
  return Object.keys(EMPTY).filter(function (key) { return !!filters[key]; }).length;
}

function selectFor(name, label, labels, value, onChange) {
  return dom.h('select', { name: name, 'aria-label': label, onchange: onChange }, [
    dom.h('option', { value: '' }, 'All ' + label.toLowerCase()),
    Object.keys(labels).map(function (key) {
      return dom.h('option', { value: key, selected: key === value || null }, labels[key]);
    }),
  ]);
}

function filterBar(options) {
  var filters = normalizeFilters(options.value);
  var countEl = dom.h('span', { className: 'filters__count' });

  function emit() {
    options.onChange(normalizeFilters(filters));
  }

  var technicianLabels = {};
  (options.technicians || []).forEach(function (t) { technicianLabels[t.id] = t.name; });

  var search = dom.h('input', {
    type: 'search', name: 'q', placeholder: 'Search title, site or ID', value: filters.q,
    oninput: function (e) { filters.q = e.target.value; emit(); },
  });

  var el = dom.h('div', { className: 'filters', role: 'search' }, [
    search,
    selectFor('status', 'Statuses', format.STATUS_LABELS, filters.status, function (e) { filters.status = e.target.value; emit(); }),
    selectFor('priority', 'Priorities', format.PRIORITY_LABELS, filters.priority, function (e) { filters.priority = e.target.value; emit(); }),
    selectFor('technician', 'Technicians', technicianLabels, filters.technician, function (e) { filters.technician = e.target.value; emit(); }),
    countEl,
  ]);

  return {
    el: el,
    setCount: function (shown, total) { countEl.textContent = shown + ' of ' + total; },
  };
}

module.exports = { filterBar: filterBar, normalizeFilters: normalizeFilters, activeFilterCount: activeFilterCount };
