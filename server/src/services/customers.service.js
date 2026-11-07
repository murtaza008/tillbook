import { withTransaction } from '#src/lib/db.js';
import { conflict, notFound } from '#src/lib/errors.js';
import { escapeRegex, toMongoSort } from '#src/lib/pagination.js';
import { Customer } from '#src/models/Customer.js';
import { Sale } from '#src/models/Sale.js';
import { serializeCustomer } from '#src/serializers/customer.js';
import { canSeeCost } from '#src/serializers/visibility.js';
import { diffChanges, hasChanges, logActivity } from './activity.service.js';

const digits = (value) => value.replace(/\D/g, '');

// What a customer actually spent: sale totals less anything refunded.
const NET_TOTAL = { $subtract: ['$total', '$refundedTotal'] };

function customersFilter({ q, status }) {
  const filter = { deletedAt: status === 'deleted' ? { $ne: null } : null };
  if (!q) return filter;
  const pattern = new RegExp(escapeRegex(q), 'i');
  const or = [{ name: pattern }, { email: pattern }, { phone: pattern }];
  // "555 0142" should find "+1 (555) 014-2…": match phone digits ignoring formatting.
  const phoneDigits = digits(q);
  if (phoneDigits.length >= 3) {
    or.push({ phone: new RegExp(phoneDigits.split('').join('\\D*')) });
  }
  filter.$or = or;
  return filter;
}

/**
 * Visits, net spend and last purchase for each customer, worked out from their sales (so
 * they can never drift from the sales and returns themselves).
 */
const withStats = [
  {
    $lookup: {
      from: 'sales',
      localField: '_id',
      foreignField: 'customer',
      as: 'stats',
      pipeline: [
        {
          $group: {
            _id: null,
            visits: { $sum: 1 },
            totalSpent: { $sum: NET_TOTAL },
            lastPurchaseAt: { $max: '$createdAt' },
          },
        },
      ],
    },
  },
  {
    $addFields: {
      visits: { $ifNull: [{ $first: '$stats.visits' }, 0] },
      totalSpent: { $ifNull: [{ $first: '$stats.totalSpent' }, 0] },
      lastPurchaseAt: { $ifNull: [{ $first: '$stats.lastPurchaseAt' }, null] },
    },
  },
  { $project: { stats: 0 } },
];

const STAT_SORTS = new Set(['visits', 'totalSpent', 'lastPurchaseAt']);

export async function listCustomers({ page, limit, sort, q, status }) {
  const filter = customersFilter({ q, status });
  const window = [{ $sort: toMongoSort(sort) }, { $skip: (page - 1) * limit }, { $limit: limit }];
  // Sorting by a stat needs the stats of every match first; otherwise page, then look up.
  const sortField = sort.replace(/^-/, '');
  const pipeline = STAT_SORTS.has(sortField)
    ? [...withStats, ...window]
    : [...window, ...withStats];

  const [{ data, total }] = await Customer.aggregate([
    { $match: filter },
    { $facet: { data: pipeline, total: [{ $count: 'n' }] } },
  ]);
  return {
    data: data.map((c) => serializeCustomer(c, statsOf(c))),
    page,
    limit,
    total: total[0]?.n ?? 0,
  };
}

const statsOf = (c) => ({
  visits: c.visits ?? 0,
  totalSpent: c.totalSpent ?? 0,
  lastPurchaseAt: c.lastPurchaseAt ?? null,
});

/** One customer with their purchase summary and most-bought products. */
export async function getCustomer(id, role) {
  const customer = await Customer.findById(id).lean();
  if (!customer) throw notFound('Customer not found.');

  const [summary] = await Sale.aggregate([
    { $match: { customer: customer._id } },
    {
      $group: {
        _id: null,
        visits: { $sum: 1 },
        totalSpent: { $sum: NET_TOTAL },
        refunded: { $sum: '$refundedTotal' },
        items: { $sum: '$itemCount' },
        returnedItems: { $sum: { $sum: '$lines.returnedQuantity' } },
        firstPurchaseAt: { $min: '$createdAt' },
        lastPurchaseAt: { $max: '$createdAt' },
        profit: {
          $sum: {
            $subtract: [
              { $subtract: ['$total', { $add: ['$taxTotal', '$refundedNet'] }] },
              { $subtract: ['$costTotal', '$returnedCost'] },
            ],
          },
        },
      },
    },
  ]);

  const topProducts = await Sale.aggregate([
    { $match: { customer: customer._id } },
    { $unwind: '$lines' },
    {
      $group: {
        _id: '$lines.product',
        name: { $last: '$lines.name' },
        sku: { $last: '$lines.sku' },
        quantity: { $sum: { $subtract: ['$lines.quantity', '$lines.returnedQuantity'] } },
      },
    },
    { $match: { quantity: { $gt: 0 } } },
    { $sort: { quantity: -1, name: 1 } },
    { $limit: 5 },
  ]);

  const visits = summary?.visits ?? 0;
  const totalSpent = summary?.totalSpent ?? 0;
  return {
    ...serializeCustomer(customer, {
      visits,
      totalSpent,
      lastPurchaseAt: summary?.lastPurchaseAt ?? null,
    }),
    summary: {
      refunded: summary?.refunded ?? 0,
      // Items they kept: returned units come off.
      items: (summary?.items ?? 0) - (summary?.returnedItems ?? 0),
      averageSale: visits ? Math.round(totalSpent / visits) : 0,
      firstPurchaseAt: summary?.firstPurchaseAt ?? null,
      ...(canSeeCost(role) ? { profit: summary?.profit ?? 0 } : {}),
    },
    topProducts: topProducts.map((p) => ({
      product: String(p._id),
      name: p.name,
      sku: p.sku,
      quantity: p.quantity,
    })),
  };
}

/** One phone number, one customer: quick-create at the till must not make duplicates. */
async function assertPhoneFree(phone, exceptId) {
  if (!phone || digits(phone).length === 0) return;
  const pattern = new RegExp(`^\\D*${digits(phone).split('').join('\\D*')}\\D*$`);
  const existing = await Customer.findOne({
    phone: pattern,
    deletedAt: null,
    ...(exceptId ? { _id: { $ne: exceptId } } : {}),
  }).lean();
  if (existing) {
    throw conflict(`${existing.name} already has this phone number.`, {
      phone: `Already used by ${existing.name}`,
    });
  }
}

const AUDIT_OMIT = ['deletedAt'];

export async function createCustomer(input, audit) {
  await assertPhoneFree(input.phone);
  const customer = await Customer.create(input);
  await logActivity({
    ...audit,
    action: 'create',
    entity: 'customer',
    entityId: customer._id,
    label: customer.name,
    after: customer,
    omit: AUDIT_OMIT,
  });
  return serializeCustomer(customer, statsOf({}));
}

export async function updateCustomer(id, input, audit) {
  const customer = await Customer.findOne({ _id: id, deletedAt: null });
  if (!customer) throw notFound('Customer not found or deleted.');
  if (input.phone !== undefined) await assertPhoneFree(input.phone, customer._id);

  const before = customer.toObject();
  customer.set(input);
  const changes = diffChanges(before, customer.toObject(), { omit: AUDIT_OMIT });
  if (hasChanges(changes)) {
    await withTransaction(async (session) => {
      await customer.save({ session });
      await logActivity({
        ...audit,
        session,
        action: 'update',
        entity: 'customer',
        entityId: customer._id,
        label: customer.name,
        changes,
      });
    });
  }
  return getCustomer(id, audit.actor.role);
}

/** Soft delete: past invoices keep the name they were sold under. */
export async function deleteCustomer(id, audit) {
  const customer = await Customer.findOne({ _id: id, deletedAt: null });
  if (!customer) throw notFound('Customer not found.');
  customer.deletedAt = new Date();
  await withTransaction(async (session) => {
    await customer.save({ session });
    await logActivity({
      ...audit,
      session,
      action: 'delete',
      entity: 'customer',
      entityId: customer._id,
      label: customer.name,
      changes: {
        before: { deletedAt: null },
        after: { deletedAt: customer.deletedAt.toISOString() },
      },
    });
  });
}

export async function restoreCustomer(id, audit) {
  const customer = await Customer.findById(id);
  if (!customer) throw notFound('Customer not found.');
  if (customer.deletedAt) {
    // Someone may have been added with the same phone meanwhile.
    await assertPhoneFree(customer.phone, customer._id);
    const deletedAt = customer.deletedAt.toISOString();
    customer.deletedAt = null;
    await withTransaction(async (session) => {
      await customer.save({ session });
      await logActivity({
        ...audit,
        session,
        action: 'restore',
        entity: 'customer',
        entityId: customer._id,
        label: customer.name,
        changes: { before: { deletedAt }, after: { deletedAt: null } },
      });
    });
  }
  return getCustomer(id, audit.actor.role);
}
