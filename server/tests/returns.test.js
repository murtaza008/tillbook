import crypto from 'node:crypto';
import { beforeAll, describe, expect, it } from 'vitest';
import { ActivityLog } from '#src/models/ActivityLog.js';
import { Counter } from '#src/models/Counter.js';
import { Product } from '#src/models/Product.js';
import { Return } from '#src/models/Return.js';
import { Sale } from '#src/models/Sale.js';
import { Settings } from '#src/models/Settings.js';
import { StockMovement } from '#src/models/StockMovement.js';
import { createProduct, findCostFields, signInAs, useTestDb } from './helpers.js';

useTestDb();

let admin;
let staff;

beforeAll(async () => {
  admin = await signInAs('admin');
  staff = await signInAs('staff');
});

const stockOf = async (product) => (await Product.findById(product._id).lean()).stock;

async function sell(lines, extra = {}, agent = staff.agent) {
  const res = await agent
    .post('/api/v1/sales')
    .send({
      lines: lines.map(([product, quantity, discount]) => ({
        product: String(product._id),
        quantity,
        ...(discount ? { discount } : {}),
      })),
      paymentMethod: 'card',
      ...extra,
    })
    .expect(201);
  return res.body.data;
}

function returnItems(sale, lines, extra = {}, agent = staff.agent) {
  return agent.post(`/api/v1/sales/${sale.id}/returns`).send({
    lines: lines.map(([product, quantity]) => ({ product: String(product._id), quantity })),
    reason: 'damaged',
    refundMethod: 'cash',
    ...extra,
  });
}

/** Everything a return writes, to prove a failed one wrote nothing. */
async function snapshot(sale, products) {
  const doc = await Sale.findById(sale.id).lean();
  return {
    returns: await Return.countDocuments(),
    movements: await StockMovement.countDocuments({ type: 'return' }),
    activity: await ActivityLog.countDocuments({ entity: 'return' }),
    seq: (await Counter.findById('return').lean())?.seq ?? 0,
    stock: await Promise.all(products.map(stockOf)),
    returned: doc.lines.map((l) => l.returnedQuantity),
    status: doc.status,
    refunded: doc.refundedTotal,
  };
}

describe('POST /sales/:id/returns', () => {
  it('restocks, refunds, numbers returns in sequence and updates the sale', async () => {
    const cable = await createProduct({ sellingPrice: 899, buyingPrice: 350, stock: 10 });
    const charger = await createProduct({ sellingPrice: 4499, buyingPrice: 2100, stock: 5 });
    const sale = await sell([
      [cable, 3],
      [charger, 1],
    ]);
    expect(await stockOf(cable)).toBe(7);

    const first = await returnItems(sale, [[cable, 2]]).expect(201);
    const ret = first.body.data;
    expect(ret.number).toMatch(/^RET-\d{6}$/);
    expect(ret).toMatchObject({
      sale: { id: sale.id, invoiceNo: sale.invoiceNo },
      reason: 'damaged',
      refundMethod: 'cash',
      totalRefund: 2 * 899,
      itemCount: 2,
      user: { name: staff.user.name },
    });
    expect(ret.lines).toEqual([
      expect.objectContaining({ product: String(cable._id), quantity: 2, refundAmount: 1798 }),
    ]);
    expect(await stockOf(cable)).toBe(9);

    let doc = await Sale.findById(sale.id).lean();
    expect(doc.status).toBe('partially_returned');
    expect(doc.refundedTotal).toBe(1798);
    expect(doc.lines.map((l) => l.returnedQuantity)).toEqual([2, 0]);

    const movement = await StockMovement.findOne({ refType: 'Return', refId: ret.id }).lean();
    expect(movement).toMatchObject({
      type: 'return',
      quantity: 2,
      balanceAfter: 9,
      refLabel: ret.number,
      unitCost: 350,
    });
    const log = await ActivityLog.findOne({ entity: 'return', entityId: ret.id }).lean();
    expect(log.label).toBe(`${ret.number} for ${sale.invoiceNo}`);
    expect(log.changes.after).toMatchObject({ totalRefund: 1798, reason: 'Faulty or damaged' });

    // The rest comes back: the sale is fully returned.
    const second = await returnItems(sale, [
      [cable, 1],
      [charger, 1],
    ]).expect(201);
    const n = Number(ret.number.slice(4));
    expect(second.body.data.number).toBe(`RET-${String(n + 1).padStart(6, '0')}`);
    doc = await Sale.findById(sale.id).lean();
    expect(doc.status).toBe('returned');
    expect(doc.refundedTotal).toBe(sale.total);
    expect(await stockOf(charger)).toBe(5);
  });

  it('never refunds more than was paid, even one unit at a time with tax and discounts', async () => {
    await Settings.updateOne({ _id: 'shop' }, { $set: { taxRate: 8.25 } }, { upsert: true });
    try {
      const product = await createProduct({ sellingPrice: 1000, stock: 10 });
      const sale = await sell([[product, 3, { type: 'percent', value: 10 }]], {
        cartDiscount: { type: 'amount', value: 100 },
      });
      const refunds = [];
      for (let i = 0; i < 3; i += 1) {
        const res = await returnItems(sale, [[product, 1]]).expect(201);
        refunds.push(res.body.data.totalRefund);
      }
      expect(refunds.reduce((a, b) => a + b, 0)).toBe(sale.total);
      expect(Math.max(...refunds) - Math.min(...refunds)).toBeLessThanOrEqual(1);
    } finally {
      await Settings.updateOne({ _id: 'shop' }, { $set: { taxRate: 0 } });
    }
  });

  it('refuses to return more than was sold, and writes nothing', async () => {
    const product = await createProduct({ name: 'Wired earphones', stock: 10 });
    const sale = await sell([[product, 2]]);
    await returnItems(sale, [[product, 1]]).expect(201);
    const before = await snapshot(sale, [product]);

    const res = await returnItems(sale, [[product, 2]]).expect(400);
    expect(res.body.error.message).toBe(
      'Only 1 of “Wired earphones” can still be returned (2 sold, 1 already back).',
    );
    expect(res.body.error.fields['lines.0.quantity']).toBe('At most 1');
    expect(await snapshot(sale, [product])).toEqual(before);

    await returnItems(sale, [[product, 1]]).expect(201);
    const done = await returnItems(sale, [[product, 1]]).expect(400);
    expect(done.body.error.message).toBe('All of “Wired earphones” has already been returned.');
  });

  it('refuses items that are not on the invoice', async () => {
    const sold = await createProduct();
    const other = await createProduct();
    const sale = await sell([[sold, 1]]);
    const res = await returnItems(sale, [[other, 1]]).expect(400);
    expect(res.body.error.fields['lines.0.product']).toBe('Not on this invoice');
  });

  it('writes nothing when one line of a return is invalid', async () => {
    const a = await createProduct({ stock: 10 });
    const b = await createProduct({ stock: 10 });
    const sale = await sell([
      [a, 2],
      [b, 1],
    ]);
    const before = await snapshot(sale, [a, b]);
    await returnItems(sale, [
      [a, 1],
      [b, 5],
    ]).expect(400);
    expect(await snapshot(sale, [a, b])).toEqual(before);
  });

  it('lets only one of two simultaneous returns take the last unit', async () => {
    const product = await createProduct({ stock: 5 });
    const sale = await sell([[product, 1]]);
    const results = await Promise.all([
      returnItems(sale, [[product, 1]]),
      returnItems(sale, [[product, 1]], {}, admin.agent),
    ]);
    // The loser sees "nothing left to return" (400) or the conflict guard (409).
    const statuses = results.map((r) => r.status).sort();
    expect(statuses[0]).toBe(201);
    expect([400, 409]).toContain(statuses[1]);
    expect(await stockOf(product)).toBe(5);
    expect(await Return.countDocuments({ sale: sale.id })).toBe(1);
  });

  it('never refunds twice for the same request', async () => {
    const product = await createProduct({ stock: 5 });
    const sale = await sell([[product, 2]]);
    const clientId = crypto.randomUUID();
    const first = await returnItems(sale, [[product, 1]], { clientId }).expect(201);
    const retry = await returnItems(sale, [[product, 1]], { clientId }).expect(200);
    expect(retry.body).toMatchObject({ replayed: true, data: { number: first.body.data.number } });
    expect(await stockOf(product)).toBe(4);
  });

  it('validates the request', async () => {
    const product = await createProduct();
    const sale = await sell([[product, 1]]);
    await returnItems(sale, []).expect(400);
    await returnItems(sale, [[product, 0]]).expect(400);
    await returnItems(sale, [[product, 1]], { reason: 'bored' }).expect(400);
    const other = await returnItems(sale, [[product, 1]], { reason: 'other' }).expect(400);
    expect(other.body.error.fields.note).toBe('Say why the items came back');
    await returnItems(sale, [[product, 1]], { reason: 'other', note: 'Gift duplicate' }).expect(
      201,
    );
    await staff.agent
      .post('/api/v1/sales/0123456789abcdef01234567/returns')
      .send({
        lines: [{ product: String(product._id), quantity: 1 }],
        reason: 'damaged',
        refundMethod: 'cash',
      })
      .expect(404);
  });
});

describe('profit after returns', () => {
  it('takes the returned revenue and cost off the sale profit', async () => {
    const product = await createProduct({ sellingPrice: 1000, buyingPrice: 400, stock: 10 });
    const sale = await sell([[product, 3]], {}, admin.agent);
    expect(sale.profit).toBe(3 * 600);

    await returnItems(sale, [[product, 1]]).expect(201);
    const res = await admin.agent.get(`/api/v1/sales/${sale.id}`).expect(200);
    expect(res.body.data.profit).toBe(2 * 600);
    expect(res.body.data.lines[0]).toMatchObject({ returnedQuantity: 1, profit: 2 * 600 });
  });
});

describe('what staff can see', () => {
  it('never shows staff the cost of returned goods', async () => {
    const product = await createProduct({ stock: 10 });
    const sale = await sell([[product, 2]]);
    const created = await returnItems(sale, [[product, 1]]).expect(201);
    expect(findCostFields(created.body)).toEqual([]);

    const urls = [
      `/api/v1/returns/${created.body.data.id}`,
      '/api/v1/returns',
      `/api/v1/sales/${sale.id}`,
      '/api/v1/sales',
    ];
    for (const url of urls) {
      const res = await staff.agent.get(url).expect(200);
      expect(findCostFields(res.body), url).toEqual([]);
    }

    const asAdmin = await admin.agent.get(`/api/v1/returns/${created.body.data.id}`).expect(200);
    expect(asAdmin.body.data).toMatchObject({ costTotal: 500 });
    expect(asAdmin.body.data.lines[0].unitCost).toBe(500);
  });
});

describe('GET /sales', () => {
  it('filters, searches and summarises sales', async () => {
    const product = await createProduct({ sellingPrice: 2000, buyingPrice: 800, stock: 50 });
    const cash = await sell([[product, 1]], { paymentMethod: 'cash', amountTendered: 2000 });
    const card = await sell([[product, 2]]);
    await returnItems(card, [[product, 1]]).expect(201);

    const byMethod = await admin.agent.get('/api/v1/sales?paymentMethod=cash').expect(200);
    expect(byMethod.body.data.map((s) => s.id)).toContain(cash.id);
    expect(byMethod.body.data.every((s) => s.paymentMethod === 'cash')).toBe(true);

    const byStatus = await admin.agent.get('/api/v1/sales?status=partially_returned').expect(200);
    expect(byStatus.body.data.map((s) => s.id)).toEqual(expect.arrayContaining([card.id]));

    const byNumber = await staff.agent.get(`/api/v1/sales?q=${card.invoiceNo}`).expect(200);
    expect(byNumber.body.data).toHaveLength(1);
    expect(byNumber.body.data[0]).toMatchObject({
      invoiceNo: card.invoiceNo,
      itemCount: 2,
      total: 4000,
      refundedTotal: 2000,
      status: 'partially_returned',
      cashier: { name: staff.user.name },
    });
    expect(byNumber.body.summary).toEqual({ count: 1, total: 4000, refunded: 2000 });

    const asAdmin = await admin.agent.get(`/api/v1/sales?q=${card.invoiceNo}`).expect(200);
    expect(asAdmin.body.summary).toEqual({ count: 1, total: 4000, refunded: 2000, profit: 1200 });
    expect(asAdmin.body.data[0].profit).toBe(1200);
  });

  it('filters by date range using exact instants', async () => {
    const product = await createProduct({ stock: 5 });
    const sale = await sell([[product, 1]]);
    const created = new Date((await Sale.findById(sale.id).lean()).createdAt);
    const iso = (ms) => new Date(created.getTime() + ms).toISOString();

    const inside = await admin.agent
      .get('/api/v1/sales')
      .query({ from: iso(-60_000), to: iso(60_000) })
      .expect(200);
    expect(inside.body.data.map((s) => s.id)).toContain(sale.id);

    const after = await admin.agent
      .get('/api/v1/sales')
      .query({ from: iso(60_000) })
      .expect(200);
    expect(after.body.data.map((s) => s.id)).not.toContain(sale.id);

    await admin.agent.get('/api/v1/sales?from=2026-11-07').expect(400);
  });

  it('lists the cashiers who have sold, for the filter', async () => {
    const res = await staff.agent.get('/api/v1/sales/cashiers').expect(200);
    expect(res.body.data.map((c) => c.name)).toEqual(
      expect.arrayContaining([staff.user.name, admin.user.name]),
    );
  });
});

describe('GET /returns', () => {
  it('lists returns with filters and a refund total', async () => {
    const product = await createProduct({ sellingPrice: 1500, stock: 20 });
    const sale = await sell([[product, 4]]);
    const a = await returnItems(sale, [[product, 1]], { refundMethod: 'card' }).expect(201);
    await returnItems(sale, [[product, 1]], { reason: 'wrong_item' }).expect(201);

    const byInvoice = await staff.agent.get(`/api/v1/returns?q=${sale.invoiceNo}`).expect(200);
    expect(byInvoice.body.summary).toEqual({ count: 2, totalRefund: 3000 });
    expect(byInvoice.body.data[0]).not.toHaveProperty('lines');

    const byMethod = await staff.agent
      .get(`/api/v1/returns?q=${sale.invoiceNo}&refundMethod=card`)
      .expect(200);
    expect(byMethod.body.data.map((r) => r.id)).toEqual([a.body.data.id]);

    const byReason = await staff.agent
      .get(`/api/v1/returns?q=${sale.invoiceNo}&reason=wrong_item`)
      .expect(200);
    expect(byReason.body.data).toHaveLength(1);

    const detail = await staff.agent.get(`/api/v1/returns/${a.body.data.id}`).expect(200);
    expect(detail.body.data.sale).toMatchObject({
      id: sale.id,
      invoiceNo: sale.invoiceNo,
      paymentMethod: 'card',
      total: 6000,
    });
  });

  it('shows the returns on the sale', async () => {
    const product = await createProduct({ stock: 5 });
    const sale = await sell([[product, 2]]);
    const ret = await returnItems(sale, [[product, 1]]).expect(201);
    const res = await staff.agent.get(`/api/v1/sales/${sale.id}`).expect(200);
    expect(res.body.data.returns).toEqual([
      expect.objectContaining({ id: ret.body.data.id, number: ret.body.data.number }),
    ]);
  });
});
