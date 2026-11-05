import mongoose from 'mongoose';
import { ActivityLog } from '#src/models/ActivityLog.js';

// Never written to the log, whatever the entity.
const ALWAYS_OMIT = new Set(['_id', '__v', 'passwordHash', 'createdAt', 'updatedAt']);

function normalize(value) {
  if (value === undefined) return null;
  if (value instanceof Date) return value.toISOString();
  if (value instanceof mongoose.Types.ObjectId) return String(value);
  if (Array.isArray(value)) return value.map(normalize);
  if (value && typeof value === 'object') {
    if (typeof value.toObject === 'function') return normalize(value.toObject());
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, normalize(v)]));
  }
  return value;
}

function plain(doc) {
  if (!doc) return null;
  return normalize(typeof doc.toObject === 'function' ? doc.toObject() : doc);
}

/**
 * Before/after of changed fields only.
 *   create → { before: null, after: {...all fields} }
 *   update → { before: { price: 100 }, after: { price: 120 } }
 *   delete → { before: {...all fields}, after: null }
 */
export function diffChanges(before, after, { omit = [] } = {}) {
  const skip = new Set([...ALWAYS_OMIT, ...omit]);
  const a = plain(before);
  const b = plain(after);
  const strip = (obj) => Object.fromEntries(Object.entries(obj).filter(([k]) => !skip.has(k)));

  if (!a && b) return { before: null, after: strip(b) };
  if (a && !b) return { before: strip(a), after: null };
  if (!a && !b) return { before: null, after: null };

  const changedBefore = {};
  const changedAfter = {};
  for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (skip.has(key)) continue;
    if (JSON.stringify(a[key] ?? null) !== JSON.stringify(b[key] ?? null)) {
      changedBefore[key] = a[key] ?? null;
      changedAfter[key] = b[key] ?? null;
    }
  }
  return { before: changedBefore, after: changedAfter };
}

export function hasChanges(changes) {
  return (
    Object.keys(changes.after ?? {}).length > 0 || Object.keys(changes.before ?? {}).length > 0
  );
}

/**
 * Write one activity entry. Pass `session` to include it in a transaction so the log
 * and the change commit (or roll back) together.
 */
export async function logActivity({
  actor,
  action,
  entity,
  entityId,
  label = '',
  before = null,
  after = null,
  changes,
  omit,
  ip = '',
  session,
}) {
  const diff = changes ?? diffChanges(before, after, { omit });
  if (action === 'update' && !hasChanges(diff)) return null;

  const [entry] = await ActivityLog.create(
    [
      {
        user: actor?.id ?? null,
        userName: actor?.name ?? 'System',
        action,
        entity,
        entityId: entityId ?? null,
        label,
        changes: diff,
        ip,
      },
    ],
    { session },
  );
  return entry;
}

/** Actor + IP from an authenticated request. */
export const auditContext = (req) => ({ actor: req.user, ip: req.ip ?? '' });
