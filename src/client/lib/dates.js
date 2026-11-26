'use strict';

var HOUR = 3600 * 1000;
var DAY = 24 * HOUR;

function toDate(value) {
  if (value instanceof Date) return value;
  if (value === null || value === undefined || value === '') return null;
  var d = new Date(value);
  return isNaN(d.getTime()) ? null : d;
}

function hoursBetween(a, b) {
  var start = toDate(a);
  var end = toDate(b);
  if (!start || !end) return null;
  return (end.getTime() - start.getTime()) / HOUR;
}

function isOverdue(order, now) {
  if (!order || !order.dueAt) return false;
  if (order.status === 'completed' || order.status === 'cancelled') return false;
  var due = toDate(order.dueAt);
  return !!due && due.getTime() < toDate(now || new Date()).getTime();
}

function startOfUtcDay(value) {
  var d = toDate(value);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

module.exports = {
  HOUR: HOUR,
  DAY: DAY,
  toDate: toDate,
  hoursBetween: hoursBetween,
  isOverdue: isOverdue,
  startOfUtcDay: startOfUtcDay,
};
