'use strict';

const STATUSES = ['open', 'assigned', 'in_progress', 'completed', 'cancelled'];
const PRIORITIES = ['low', 'medium', 'high', 'urgent'];
const CATEGORIES = ['hvac', 'plumbing', 'electrical', 'controls', 'refrigeration'];

const TRANSITIONS = {
  open: ['assigned', 'cancelled'],
  assigned: ['in_progress', 'open', 'cancelled'],
  in_progress: ['completed', 'assigned'],
  completed: [],
  cancelled: [],
};

function isIsoDate(value) {
  return typeof value === 'string' && !Number.isNaN(Date.parse(value)) && /^\d{4}-\d{2}-\d{2}T/.test(value);
}

function validateNewWorkOrder(input, { sites }) {
  const errors = {};
  const body = input && typeof input === 'object' ? input : {};
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  if (title.length < 3) errors.title = 'must be at least 3 characters';
  if (title.length > 120) errors.title = 'must be at most 120 characters';
  if (!sites.some((s) => s.id === body.siteId)) errors.siteId = 'unknown site';
  const category = body.category || 'hvac';
  if (!CATEGORIES.includes(category)) errors.category = `must be one of ${CATEGORIES.join(', ')}`;
  const priority = body.priority || 'medium';
  if (!PRIORITIES.includes(priority)) errors.priority = `must be one of ${PRIORITIES.join(', ')}`;
  if (!isIsoDate(body.dueAt)) errors.dueAt = 'must be an ISO-8601 timestamp';
  const estimateHours = body.estimateHours === undefined ? 2 : Number(body.estimateHours);
  if (!Number.isFinite(estimateHours) || estimateHours <= 0 || estimateHours > 80) errors.estimateHours = 'must be between 0 and 80';
  const notes = typeof body.notes === 'string' ? body.notes.slice(0, 2000) : '';

  return {
    ok: Object.keys(errors).length === 0,
    errors,
    value: { title, siteId: body.siteId, category, priority, dueAt: body.dueAt, estimateHours, notes },
  };
}

function validateTransition(order, patch, { technicians }) {
  const errors = {};
  if (!patch || typeof patch !== 'object') return { ok: false, errors: { body: 'expected an object' } };
  if (patch.status !== undefined) {
    if (!STATUSES.includes(patch.status)) errors.status = `must be one of ${STATUSES.join(', ')}`;
    else if (patch.status !== order.status && !TRANSITIONS[order.status].includes(patch.status)) {
      errors.status = `cannot move from ${order.status} to ${patch.status}`;
    }
  }
  if (patch.technicianId !== undefined && patch.technicianId !== null) {
    if (!technicians.some((t) => t.id === patch.technicianId)) errors.technicianId = 'unknown technician';
  }
  const nextStatus = patch.status || order.status;
  const nextTech = patch.technicianId !== undefined ? patch.technicianId : order.technicianId;
  if (['assigned', 'in_progress'].includes(nextStatus) && !nextTech) {
    errors.technicianId = errors.technicianId || `required when status is ${nextStatus}`;
  }
  return { ok: Object.keys(errors).length === 0, errors };
}

module.exports = { STATUSES, PRIORITIES, CATEGORIES, TRANSITIONS, validateNewWorkOrder, validateTransition, isIsoDate };
