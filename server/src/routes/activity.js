import { Router } from 'express';
import { z } from 'zod';
import mongoose from 'mongoose';
import { ACTIVITY_ACTIONS, ACTIVITY_ENTITIES } from '@tillbook/shared/constants';
import { objectIdField } from '@tillbook/shared/schemas';
import { notFound } from '#src/lib/errors.js';
import { escapeRegex, listQuery, paginate } from '#src/lib/pagination.js';
import { idParam, instant } from '#src/lib/params.js';
import { requireAuth, requireRole } from '#src/middleware/auth.js';
import { validate } from '#src/middleware/validate.js';
import { ActivityLog } from '#src/models/ActivityLog.js';

export const activityRouter = Router();

const query = listQuery(['createdAt'], '-createdAt', {
  user: objectIdField.optional(),
  entity: z.enum(Object.keys(ACTIVITY_ENTITIES)).optional(),
  action: z.enum(Object.values(ACTIVITY_ACTIONS)).optional(),
  entityId: objectIdField.optional(),
  from: instant.optional(),
  to: instant.optional(),
});

const id = (value) => (value ? String(value) : null);

function serializeEntry(entry, { withChanges }) {
  const before = entry.changes?.before ?? null;
  const after = entry.changes?.after ?? null;
  return {
    id: id(entry._id),
    user: { id: id(entry.user), name: entry.userName },
    action: entry.action,
    entity: entry.entity,
    entityId: id(entry.entityId),
    label: entry.label ?? '',
    // Which fields changed, for the list; the values come with the detail.
    fields: [...new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})])],
    ...(withChanges ? { changes: { before, after }, ip: entry.ip ?? '' } : {}),
    createdAt: entry.createdAt,
  };
}

// The log shows cost changes and who did what: admins only.
activityRouter.use(requireAuth, requireRole('admin'));

activityRouter.get('/', validate({ query }), async (req, res) => {
  const { user, entity, action, entityId, from, to, q } = req.valid.query;
  const filter = {};
  if (user) filter.user = new mongoose.Types.ObjectId(user);
  if (entity) filter.entity = entity;
  if (action) filter.action = action;
  if (entityId) filter.entityId = new mongoose.Types.ObjectId(entityId);
  if (from || to) {
    filter.createdAt = {};
    if (from) filter.createdAt.$gte = from;
    if (to) filter.createdAt.$lte = to;
  }
  if (q) filter.label = new RegExp(escapeRegex(q), 'i');
  res.json(
    await paginate(ActivityLog, filter, req.valid.query, {
      map: (entry) => serializeEntry(entry, { withChanges: false }),
    }),
  );
});

activityRouter.get('/:id', validate({ params: idParam }), async (req, res) => {
  const entry = await ActivityLog.findById(req.valid.params.id).lean();
  if (!entry) throw notFound('Activity entry not found.');
  res.json({ data: serializeEntry(entry, { withChanges: true }) });
});
