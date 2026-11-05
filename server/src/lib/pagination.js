import { z } from 'zod';
import { PAGINATION } from '@tillbook/shared/constants';

/**
 * Query schema for list endpoints: ?page=1&limit=25&sort=-createdAt&q=cable
 * `sortable` whitelists the fields a client may sort by.
 */
export function listQuery(sortable, defaultSort = '-createdAt', extra = {}) {
  const sortValues = sortable.flatMap((field) => [field, `-${field}`]);
  return z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce
      .number()
      .int()
      .min(1)
      .max(PAGINATION.MAX_LIMIT)
      .default(PAGINATION.DEFAULT_LIMIT),
    sort: z.enum(sortValues).default(defaultSort),
    q: z.string().trim().max(100).optional().default(''),
    ...extra,
  });
}

/** "-createdAt" → { createdAt: -1, _id: -1 } (the _id tiebreak keeps paging stable). */
export function toMongoSort(sort) {
  const desc = sort.startsWith('-');
  const field = desc ? sort.slice(1) : sort;
  return { [field]: desc ? -1 : 1, _id: desc ? -1 : 1 };
}

export const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Case-insensitive "contains" across fields, for small collections and prefix search. */
export function searchFilter(q, fields) {
  if (!q) return {};
  const pattern = new RegExp(escapeRegex(q), 'i');
  return { $or: fields.map((field) => ({ [field]: pattern })) };
}

export async function paginate(
  model,
  filter,
  { page, limit, sort },
  { select, populate, map } = {},
) {
  let query = model
    .find(filter)
    .sort(toMongoSort(sort))
    .skip((page - 1) * limit)
    .limit(limit)
    .lean();
  if (select) query = query.select(select);
  if (populate) query = query.populate(populate);

  const [rows, total] = await Promise.all([query, model.countDocuments(filter)]);
  return { data: map ? rows.map(map) : rows, page, limit, total };
}
