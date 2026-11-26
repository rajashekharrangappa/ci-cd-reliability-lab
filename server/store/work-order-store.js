'use strict';

const fs = require('fs');
const path = require('path');
const { validateNewWorkOrder, validateTransition } = require('../lib/validate');
const { badRequest, notFound, conflict } = require('../lib/http-errors');

const HOUR = 3600 * 1000;
const DAY = 24 * HOUR;
const ACTIVE = new Set(['open', 'assigned', 'in_progress']);
const PRIORITY_RANK = { urgent: 0, high: 1, medium: 2, low: 3 };

function loadJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function median(values) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/**
 * In-memory work-order store seeded from data/*.json. Persistence is out of
 * scope for this service; the dispatch system of record syncs nightly.
 */
class WorkOrderStore {
  constructor({ workOrders, technicians, sites, now = () => new Date() }) {
    this.orders = new Map(workOrders.map((o) => [o.id, { ...o }]));
    this.technicians = technicians.map((t) => ({ ...t }));
    this.sites = sites.map((s) => ({ ...s }));
    this.now = now;
    this.sequence = Math.max(2000, ...workOrders.map((o) => Number(o.id.replace(/\D/g, '')) || 0));
  }

  static fromDirectory(dir, options = {}) {
    return new WorkOrderStore({
      workOrders: loadJson(path.join(dir, 'work-orders.json')),
      technicians: loadJson(path.join(dir, 'technicians.json')),
      sites: loadJson(path.join(dir, 'sites.json')),
      ...options,
    });
  }

  list(filters = {}) {
    const q = (filters.q || '').toLowerCase();
    const siteNames = new Map(this.sites.map((s) => [s.id, s.name.toLowerCase()]));
    let items = [...this.orders.values()].filter((o) => {
      if (filters.status && o.status !== filters.status) return false;
      if (filters.priority && o.priority !== filters.priority) return false;
      if (filters.technician && o.technicianId !== filters.technician) return false;
      if (filters.site && o.siteId !== filters.site) return false;
      if (q && !(o.title.toLowerCase().includes(q) || o.id.toLowerCase().includes(q) || (siteNames.get(o.siteId) || '').includes(q))) return false;
      return true;
    });

    const sort = filters.sort || 'dueAt';
    const sorters = {
      dueAt: (a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt),
      createdAt: (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt),
      priority: (a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority],
    };
    if (!sorters[sort]) throw badRequest(`unsupported sort "${sort}"`);
    items.sort((a, b) => sorters[sort](a, b) || a.id.localeCompare(b.id));

    const total = items.length;
    const pageSize = Math.min(Math.max(Number(filters.pageSize) || 50, 1), 200);
    const page = Math.max(Number(filters.page) || 1, 1);
    items = items.slice((page - 1) * pageSize, page * pageSize);
    return { items, total, page, pageSize };
  }

  get(id) {
    const order = this.orders.get(id);
    if (!order) throw notFound(`work order ${id} not found`);
    return order;
  }

  create(input) {
    const result = validateNewWorkOrder(input, { sites: this.sites });
    if (!result.ok) throw badRequest('invalid work order', result.errors);
    this.sequence += 1;
    const order = {
      id: `WO-${this.sequence}`,
      ...result.value,
      status: 'open',
      technicianId: null,
      createdAt: this.now().toISOString(),
      completedAt: null,
    };
    this.orders.set(order.id, order);
    return order;
  }

  update(id, patch) {
    const order = this.get(id);
    const result = validateTransition(order, patch, { technicians: this.technicians });
    if (!result.ok) {
      if (result.errors.status && result.errors.status.startsWith('cannot move')) throw conflict(result.errors.status, result.errors);
      throw badRequest('invalid update', result.errors);
    }
    const next = { ...order };
    if (patch.technicianId !== undefined) next.technicianId = patch.technicianId;
    if (patch.status && patch.status !== order.status) {
      next.status = patch.status;
      if (patch.status === 'completed') next.completedAt = this.now().toISOString();
      if (patch.status === 'open') next.technicianId = null;
    }
    if (typeof patch.notes === 'string') next.notes = patch.notes.slice(0, 2000);
    this.orders.set(id, next);
    return next;
  }

  techniciansWithWorkload() {
    const now = this.now().getTime();
    return this.technicians.map((tech) => {
      const mine = [...this.orders.values()].filter((o) => o.technicianId === tech.id);
      const active = mine.filter((o) => ACTIVE.has(o.status));
      return {
        ...tech,
        workload: {
          active: active.length,
          urgent: active.filter((o) => o.priority === 'urgent').length,
          estimatedHours: active.reduce((sum, o) => sum + (o.estimateHours || 0), 0),
          completedTrend: this.dailySeries(mine, 'completedAt', 14, now),
        },
      };
    });
  }

  dailySeries(orders, field, days, nowMs) {
    const end = new Date(nowMs);
    const endDay = Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate());
    const series = new Array(days).fill(0);
    for (const o of orders) {
      if (!o[field]) continue;
      const t = Date.parse(o[field]);
      const d = new Date(t);
      const day = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
      const index = days - 1 - Math.round((endDay - day) / DAY);
      if (index >= 0 && index < days) series[index] += 1;
    }
    return series;
  }

  summary() {
    const now = this.now();
    const nowMs = now.getTime();
    const all = [...this.orders.values()];
    const byStatus = {};
    for (const o of all) byStatus[o.status] = (byStatus[o.status] || 0) + 1;
    const active = all.filter((o) => ACTIVE.has(o.status));
    const regionOf = new Map(this.sites.map((s) => [s.id, s.region]));
    const activeByRegion = {};
    for (const o of active) {
      const region = regionOf.get(o.siteId) || 'unknown';
      activeByRegion[region] = (activeByRegion[region] || 0) + 1;
    }
    const overdue = active
      .filter((o) => Date.parse(o.dueAt) < nowMs)
      .sort((a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt))
      .map(({ id, title, priority, dueAt, status, siteId }) => ({ id, title, priority, dueAt, status, siteId }));
    const completionHours = all
      .filter((o) => o.completedAt)
      .map((o) => (Date.parse(o.completedAt) - Date.parse(o.createdAt)) / HOUR);

    return {
      generatedAt: now.toISOString(),
      totals: { all: all.length, active: active.length },
      byStatus,
      activeByRegion,
      sitesWithActive: new Set(active.map((o) => o.siteId)).size,
      overdue,
      medianCompletionHours: median(completionHours),
      trend: {
        created: this.dailySeries(all, 'createdAt', 14, nowMs),
        completed: this.dailySeries(all, 'completedAt', 14, nowMs),
      },
    };
  }
}

module.exports = { WorkOrderStore, median };
