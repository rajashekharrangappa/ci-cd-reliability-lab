'use strict';

var dom = require('../lib/dom');

/**
 * Generic sortable data table.
 * columns: [{ key, label, render?(row), sortValue?(row), numeric? }]
 */
function compareValues(a, b) {
  if (a === b) return 0;
  if (a === null || a === undefined) return 1;
  if (b === null || b === undefined) return -1;
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  return String(a).localeCompare(String(b));
}

function sortRows(rows, column, direction) {
  if (!column) return rows.slice();
  var getter = column.sortValue || function (row) { return row[column.key]; };
  var dir = direction === 'descending' ? -1 : 1;
  return rows
    .map(function (row, index) { return { row: row, index: index }; })
    .sort(function (a, b) {
      return dir * compareValues(getter(a.row), getter(b.row)) || a.index - b.index;
    })
    .map(function (entry) { return entry.row; });
}

function dataTable(options) {
  var columns = options.columns;
  var state = { sortKey: options.sortKey || null, direction: options.direction || 'ascending' };
  var table = dom.h('table', { className: 'table' });
  var rows = options.rows || [];

  function render() {
    dom.clear(table);
    var column = columns.filter(function (c) { return c.key === state.sortKey; })[0];
    var headRow = dom.h('tr', null, columns.map(function (col) {
      var sortable = col.sortable !== false;
      return dom.h('th', {
        scope: 'col',
        'data-sortable': sortable || null,
        'aria-sort': col.key === state.sortKey ? state.direction : null,
        onclick: sortable ? function () {
          state.direction = state.sortKey === col.key && state.direction === 'ascending' ? 'descending' : 'ascending';
          state.sortKey = col.key;
          render();
        } : null,
      }, col.label);
    }));
    var body = dom.h('tbody', null, sortRows(rows, column, state.direction).map(function (row) {
      return dom.h('tr', { className: options.rowClass ? options.rowClass(row) : null },
        columns.map(function (col) {
          var content = col.render ? col.render(row) : row[col.key];
          return dom.h('td', { className: col.numeric ? 'num' : null }, content);
        }));
    }));
    dom.append(table, [dom.h('thead', null, headRow), body]);
  }

  render();
  return {
    el: table,
    setRows: function (next) { rows = next; render(); },
  };
}

module.exports = { dataTable: dataTable, sortRows: sortRows, compareValues: compareValues };
