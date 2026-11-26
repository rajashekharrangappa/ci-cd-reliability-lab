'use strict';

var dates = require('./dates');

var STATUS_LABELS = {
  open: 'Open',
  assigned: 'Assigned',
  in_progress: 'In progress',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

var PRIORITY_LABELS = { low: 'Low', medium: 'Medium', high: 'High', urgent: 'Urgent' };

var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function pad(n) {
  return n < 10 ? '0' + n : String(n);
}

function statusLabel(status) {
  return STATUS_LABELS[status] || String(status || 'Unknown');
}

function priorityLabel(priority) {
  return PRIORITY_LABELS[priority] || String(priority || '—');
}

/** Formats an ISO timestamp as "26 Nov 14:05" in UTC (dispatch works in UTC). */
function shortDateTime(value) {
  var d = dates.toDate(value);
  if (!d) return '—';
  return d.getUTCDate() + ' ' + MONTHS[d.getUTCMonth()] + ' ' + pad(d.getUTCHours()) + ':' + pad(d.getUTCMinutes());
}

function shortDate(value) {
  var d = dates.toDate(value);
  if (!d) return '—';
  return d.getUTCDate() + ' ' + MONTHS[d.getUTCMonth()];
}

function duration(hours) {
  if (hours === null || hours === undefined || isNaN(hours)) return '—';
  var h = Math.abs(hours);
  if (h < 1) return Math.round(h * 60) + 'm';
  if (h < 48) return (Math.round(h * 10) / 10) + 'h';
  return Math.round(h / 24) + 'd';
}

function relativeDue(order, now) {
  if (!order || !order.dueAt) return '—';
  var hours = dates.hoursBetween(now || new Date(), order.dueAt);
  if (hours === null) return '—';
  if (order.status === 'completed' || order.status === 'cancelled') return shortDate(order.dueAt);
  return hours < 0 ? duration(hours) + ' overdue' : 'in ' + duration(hours);
}

function count(n, singular, plural) {
  return n + ' ' + (n === 1 ? singular : plural || singular + 's');
}

function percent(value, digits) {
  if (value === null || value === undefined || isNaN(value)) return '—';
  return (value * 100).toFixed(digits === undefined ? 0 : digits) + '%';
}

module.exports = {
  statusLabel: statusLabel,
  priorityLabel: priorityLabel,
  shortDateTime: shortDateTime,
  shortDate: shortDate,
  duration: duration,
  relativeDue: relativeDue,
  count: count,
  percent: percent,
  STATUS_LABELS: STATUS_LABELS,
  PRIORITY_LABELS: PRIORITY_LABELS,
};
