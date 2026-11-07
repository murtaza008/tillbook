import mongoose from 'mongoose';
import { RETURN_REASONS, SOCKET_EVENTS } from '@tillbook/shared/constants';
import { lineRefund, returnableQuantity, saleStatusFor } from '@tillbook/shared/sale';
import { withTransaction } from '#src/lib/db.js';
import { broadcast, broadcastStock } from '#src/lib/realtime.js';
import { badRequest, conflict, notFound } from '#src/lib/errors.js';
import { escapeRegex, paginate } from '#src/lib/pagination.js';
import { nextNumber } from '#src/models/Counter.js';
import { Return } from '#src/models/Return.js';
import { Sale } from '#src/models/Sale.js';
import { serializeReturn } from '#src/serializers/return.js';
import { logActivity } from './activity.service.js';
import { applyMovements } from './ledger.service.js';

const oid = (value) => new mongoose.Types.ObjectId(value);

/** Check the requested lines against the invoice and price the refund for each. */
function priceReturnLines(sale, input) {
  const byProduct = new Map(sale.lines.map((line) => [String(line.product), line]));
  return input.lines.map((requested, index) => {
    const line = byProduct.get(requested.product);
    if (!line) {
      throw badRequest('One of the items isn’t on this invoice.', {
        [`lines.${index}.product`]: 'Not on this invoice',
      });
    }
    const left = returnableQuantity(line);
    if (left === 0) {
      throw badRequest(`All of “${line.name}” has already been returned.`, {
        [`lines.${index}.quantity`]: 'Nothing left to return',
      });
    }
    if (requested.quantity > left) {
      throw badRequest(
        `Only ${left} of “${line.name}” can still be returned (${line.quantity} sold, ${line.returnedQuantity ?? 0} already back).`,
        { [`lines.${index}.quantity`]: `At most ${left}` },
      );
    }
    const refund = lineRefund(line, requested.quantity);
    return {
      sold: line.quantity,
      product: line.product,
      name: line.name,
      sku: line.sku,
      quantity: requested.quantity,
      unitPrice: line.unitPrice,
      refundAmount: refund.refund,
      netAmount: refund.net,
      taxAmount: refund.tax,
      unitCost: line.unitCost,
      cost: refund.cost,
    };
  });
}

/**
 * Return goods against an invoice, in one transaction: take the next RET number, put the
 * items back in stock through the ledger, record the refund, update the sale's returned
 * quantities and status, and log it. The sale update only applies if no other return took
 * the same units meanwhile, so the same item can never be refunded twice.
 */
async function createReturnInTransaction(saleId, input, actor, audit, session) {
  const sale = await Sale.findById(saleId).session(session).lean();
  if (!sale) throw notFound('Sale not found.');
  const lines = priceReturnLines(sale, input);

  const totals = lines.reduce(
    (t, l) => ({
      refund: t.refund + l.refundAmount,
      net: t.net + l.netAmount,
      tax: t.tax + l.taxAmount,
      cost: t.cost + l.cost,
      items: t.items + l.quantity,
    }),
    { refund: 0, net: 0, tax: 0, cost: 0, items: 0 },
  );

  const number = await nextNumber('return', 'RET', { session });
  const returnId = new mongoose.Types.ObjectId();

  await applyMovements(
    lines.map((line) => ({
      product: line.product,
      quantity: line.quantity,
      type: 'return',
      refType: 'Return',
      refId: returnId,
      refLabel: number,
      unitCost: line.unitCost,
      reason: input.reason,
      note: sale.invoiceNo,
      user: actor,
    })),
    { session },
  );

  // New returned quantities → new status.
  const returnedNow = new Map(lines.map((l) => [String(l.product), l.quantity]));
  const status = saleStatusFor(
    sale.lines.map((l) => ({
      ...l,
      returnedQuantity: (l.returnedQuantity ?? 0) + (returnedNow.get(String(l.product)) ?? 0),
    })),
  );

  const inc = {
    refundedTotal: totals.refund,
    refundedNet: totals.net,
    returnedCost: totals.cost,
  };
  const arrayFilters = [];
  const guards = [];
  lines.forEach((line, i) => {
    inc[`lines.$[l${i}].returnedQuantity`] = line.quantity;
    arrayFilters.push({ [`l${i}.product`]: line.product });
    guards.push({
      $elemMatch: { product: line.product, returnedQuantity: { $lte: line.sold - line.quantity } },
    });
  });
  const updated = await Sale.updateOne(
    { _id: sale._id, lines: { $all: guards } },
    { $inc: inc, $set: { status } },
    { session, arrayFilters },
  );
  if (updated.modifiedCount !== 1) {
    throw conflict(
      'This invoice changed while the return was being saved. Reload it and try again.',
    );
  }

  const [doc] = await Return.create(
    [
      {
        _id: returnId,
        number,
        clientId: input.clientId ?? null,
        sale: sale._id,
        invoiceNo: sale.invoiceNo,
        customer: sale.customer ?? null,
        customerName: sale.customerName ?? '',
        lines: lines.map((line) => ({
          product: line.product,
          name: line.name,
          sku: line.sku,
          quantity: line.quantity,
          unitPrice: line.unitPrice,
          refundAmount: line.refundAmount,
          netAmount: line.netAmount,
          taxAmount: line.taxAmount,
          unitCost: line.unitCost,
        })),
        reason: input.reason,
        note: input.note ?? '',
        refundMethod: input.refundMethod,
        totalRefund: totals.refund,
        refundedNet: totals.net,
        refundedTax: totals.tax,
        costTotal: totals.cost,
        itemCount: totals.items,
        user: actor.id,
        userName: actor.name,
      },
    ],
    { session },
  );

  await logActivity({
    ...audit,
    session,
    action: 'create',
    entity: 'return',
    entityId: doc._id,
    label: `${number} for ${sale.invoiceNo}`,
    after: {
      number,
      invoiceNo: sale.invoiceNo,
      items: totals.items,
      totalRefund: totals.refund,
      refundMethod: input.refundMethod,
      reason: RETURN_REASONS[input.reason],
      ...(input.note ? { note: input.note } : {}),
    },
  });

  return doc;
}

/** Returns { return, replayed } — a retried request with the same clientId isn't refunded twice. */
export async function createReturn(saleId, input, audit) {
  const role = audit.actor.role;
  const actor = { id: audit.actor.id, name: audit.actor.name };

  const findReplay = async () => {
    if (!input.clientId) return null;
    const existing = await Return.findOne({ clientId: input.clientId }).lean();
    return existing ? { return: serializeReturn(existing, role), replayed: true } : null;
  };
  const replay = await findReplay();
  if (replay) return replay;

  try {
    const doc = await withTransaction((session) =>
      createReturnInTransaction(saleId, input, actor, audit, session),
    );
    broadcast(SOCKET_EVENTS.RETURN_CREATED, {
      id: String(doc._id),
      number: doc.number,
      saleId: String(doc.sale),
      invoiceNo: doc.invoiceNo,
      totalRefund: doc.totalRefund,
      createdAt: doc.createdAt,
    });
    broadcastStock(doc.lines.map((l) => l.product)).catch(() => {});
    return { return: serializeReturn(doc.toObject(), role), replayed: false };
  } catch (err) {
    if (err?.code === 11000 && err.keyPattern?.clientId) {
      const raced = await findReplay();
      if (raced) return raced;
    }
    throw err;
  }
}

export async function saleReturns(saleId, role) {
  const docs = await Return.find({ sale: saleId }).sort({ createdAt: 1 }).lean();
  return docs.map((doc) => serializeReturn(doc, role));
}

export async function getReturn(id, role) {
  const doc = await Return.findById(id).lean();
  if (!doc) throw notFound('Return not found.');
  const sale = await Sale.findById(doc.sale)
    .select('createdAt paymentMethod total cashierName')
    .lean();
  return {
    ...serializeReturn(doc, role),
    sale: {
      id: String(doc.sale),
      invoiceNo: doc.invoiceNo,
      createdAt: sale?.createdAt ?? null,
      paymentMethod: sale?.paymentMethod ?? null,
      total: sale?.total ?? null,
    },
  };
}

export function returnsFilter({ from, to, refundMethod, reason, user, q }) {
  const filter = {};
  if (from || to) {
    filter.createdAt = {};
    if (from) filter.createdAt.$gte = from;
    if (to) filter.createdAt.$lte = to;
  }
  if (refundMethod) filter.refundMethod = refundMethod;
  if (reason) filter.reason = reason;
  if (user) filter.user = oid(user);
  if (q) {
    const pattern = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ number: pattern }, { invoiceNo: pattern }, { customerName: pattern }];
  }
  return filter;
}

export async function listReturns(query, role) {
  const filter = returnsFilter(query);
  const [page, [summary]] = [
    await paginate(Return, filter, query, {
      map: (doc) => serializeReturn(doc, role, { withLines: false }),
    }),
    await Return.aggregate([
      { $match: filter },
      { $group: { _id: null, count: { $sum: 1 }, totalRefund: { $sum: '$totalRefund' } } },
    ]),
  ];
  return {
    ...page,
    summary: { count: summary?.count ?? 0, totalRefund: summary?.totalRefund ?? 0 },
  };
}
