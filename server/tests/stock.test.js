import { beforeAll, describe, expect, it } from 'vitest';
import { ActivityLog } from '#src/models/ActivityLog.js';
import { Counter } from '#src/models/Counter.js';
import { PriceChange } from '#src/models/PriceChange.js';
import { Product } from '#src/models/Product.js';
import { StockMovement } from '#src/models/StockMovement.js';
import { reconcileStock } from '#src/services/ledger.service.js';
import { createProduct, findCostFields, signInAs, useTestDb } from './helpers.js';

useTestDb();

let admin;
let staff;

beforeAll(async () => {
  admin = await signInAs('admin');
  staff = await signInAs('staff');
});

// Every product in this file starts empty, so the ledger is the only source of stock.
const emptyProduct = (overrides) => createProduct({ stock: 0, ...overrides });

function receive(lines, overrides = {}) {
  return admin.agent.post('/api/v1/stock/receipts').send({
    supplier: 'Shenzhen Parts Co.',
    reference: 'PO-4471',
    lines: lines.map(([product, quantity, unitCost = 500]) => ({
      product: String(product._id),
      quantity,
      unitCost,
    })),
    ...overrides,
  });
}

const stockOf = async (product) => (await Product.findById(product._id).lean()).stock;

describe('POST /stock/receipts', () => {
  it('adds stock, writes one movement per line and numbers receipts in sequence', async () => {
    const cable = await emptyProduct();
    const charger = await emptyProduct();

    const first = await receive([
      [cable, 24, 350],
      [charger, 6, 2100],
    ]).expect(201);
    const second = await receive([[cable, 10, 350]]).expect(201);

    const n1 = Number(first.body.data.number.slice(3));
    expect(first.body.data.number).toMatch(/^SI-\d{6}$/);
    expect(second.body.data.number).toBe(`SI-${String(n1 + 1).padStart(6, '0')}`);
    expect(first.body.data).toMatchObject({ totalQuantity: 30, totalCost: 24 * 350 + 6 * 2100 });

    expect(await stockOf(cable)).toBe(34);
    expect(await stockOf(charger)).toBe(6);

    const movements = await StockMovement.find({ product: cable._id })
      .sort({ createdAt: 1 })
      .lean();
    expect(movements.map((m) => [m.type, m.quantity, m.balanceAfter, m.refLabel])).toEqual([
      ['stock_in', 24, 24, first.body.data.number],
      ['stock_in', 10, 34, second.body.data.number],
    ]);
  });

  it('updates the buying price from the received cost, with history', async () => {
    const product = await emptyProduct({ buyingPrice: 500 });
    await receive([[product, 5, 450]]).expect(201);
    expect((await Product.findById(product._id)).buyingPrice).toBe(450);
    const change = await PriceChange.findOne({ product: product._id, source: 'stock_in' }).lean();
    expect(change).toMatchObject({ previousBuyingPrice: 500, buyingPrice: 450 });
  });

  it('can keep the buying price unchanged', async () => {
    const product = await emptyProduct({ buyingPrice: 500 });
    await receive([[product, 5, 450]], { updateBuyingPrice: false }).expect(201);
    expect((await Product.findById(product._id)).buyingPrice).toBe(500);
  });

  it('rejects the same product twice and deleted products', async () => {
    const product = await emptyProduct();
    const twice = await receive([
      [product, 1],
      [product, 2],
    ]).expect(400);
    expect(twice.body.error.fields).toHaveProperty(['lines.1.product']);

    const gone = await emptyProduct();
    await gone.updateOne({ deletedAt: new Date() });
    await receive([[gone, 3]]).expect(400);
    expect(await stockOf(gone)).toBe(0);
  });

  it('logs the receipt in the activity log', async () => {
    const product = await emptyProduct();
    const res = await receive([[product, 2, 900]]).expect(201);
    const log = await ActivityLog.findOne({
      entity: 'stock_in',
      entityId: res.body.data.id,
    }).lean();
    expect(log.changes.after).toMatchObject({ totalQuantity: 2, totalCost: 1800 });
  });

  it('is admin-only, like the whole stock area', async () => {
    const product = await emptyProduct();
    await staff.agent
      .post('/api/v1/stock/receipts')
      .send({
        supplier: 'X Ltd',
        lines: [{ product: String(product._id), quantity: 1, unitCost: 1 }],
      })
      .expect(403);
    for (const path of ['movements', 'receipts', 'low', 'summary', 'reconcile']) {
      await staff.agent.get(`/api/v1/stock/${path}`).expect(403);
    }
  });
});

describe('POST /stock/adjustments', () => {
  it('removes damaged items with a reason', async () => {
    const product = await emptyProduct();
    await receive([[product, 10]]);
    const res = await admin.agent
      .post('/api/v1/stock/adjustments')
      .send({
        product: String(product._id),
        reason: 'damaged',
        quantity: 2,
        note: 'Cracked in box',
      })
      .expect(201);
    expect(res.body.data).toMatchObject({
      type: 'adjustment',
      quantity: -2,
      balanceAfter: 8,
      reason: 'damaged',
    });
    expect(await stockOf(product)).toBe(8);

    const log = await ActivityLog.findOne({ entity: 'stock_adjustment' })
      .sort({ createdAt: -1 })
      .lean();
    expect(log.changes).toMatchObject({ before: { stock: 10 }, after: { stock: 8, change: -2 } });
  });

  it('turns a physical count into the right change', async () => {
    const product = await emptyProduct();
    await receive([[product, 10]]);
    const res = await admin.agent
      .post('/api/v1/stock/adjustments')
      .send({ product: String(product._id), reason: 'count_correction', countedQuantity: 13 })
      .expect(201);
    expect(res.body.data).toMatchObject({ quantity: 3, balanceAfter: 13 });

    await admin.agent
      .post('/api/v1/stock/adjustments')
      .send({ product: String(product._id), reason: 'count_correction', countedQuantity: 13 })
      .expect(400);
  });

  it('never takes stock below zero, and a refused change writes nothing', async () => {
    const product = await emptyProduct();
    await receive([[product, 3]]);
    const before = await StockMovement.countDocuments({ product: product._id });

    const res = await admin.agent
      .post('/api/v1/stock/adjustments')
      .send({ product: String(product._id), reason: 'lost', quantity: 4 })
      .expect(409);
    expect(res.body.error).toMatchObject({
      code: 'INSUFFICIENT_STOCK',
      details: { productId: String(product._id), available: 3, requested: 4 },
    });
    expect(await stockOf(product)).toBe(3);
    expect(await StockMovement.countDocuments({ product: product._id })).toBe(before);
  });

  it('lets only one of two simultaneous requests take the last items', async () => {
    const product = await emptyProduct();
    await receive([[product, 5]]);
    const take = () =>
      admin.agent
        .post('/api/v1/stock/adjustments')
        .send({ product: String(product._id), reason: 'lost', quantity: 5 });

    const results = await Promise.all([take(), take()]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(await stockOf(product)).toBe(0);
  });

  it('requires a valid reason', async () => {
    const product = await emptyProduct();
    await admin.agent
      .post('/api/v1/stock/adjustments')
      .send({ product: String(product._id), reason: 'because', quantity: 1 })
      .expect(400);
  });
});

describe('ledger integrity', () => {
  it('keeps every balance equal to the running sum and reconciles cleanly', async () => {
    const product = await emptyProduct();
    await receive([[product, 20]]);
    const adjust = (body) =>
      admin.agent.post('/api/v1/stock/adjustments').send({ product: String(product._id), ...body });
    await adjust({ reason: 'damaged', quantity: 3 });
    await adjust({ reason: 'count_correction', countedQuantity: 19 });
    await receive([[product, 5]]);
    await adjust({ reason: 'lost', quantity: 1 });

    const rows = await StockMovement.find({ product: product._id })
      .sort({ createdAt: 1, _id: 1 })
      .lean();
    let running = 0;
    for (const row of rows) {
      running += row.quantity;
      expect(row.balanceAfter).toBe(running);
    }
    expect(await stockOf(product)).toBe(running);
    expect(running).toBe(23);

    const report = await reconcileStock();
    expect(report.mismatches.filter((m) => m.product === String(product._id))).toEqual([]);
  });

  it('finds and fixes a stock value edited outside the ledger', async () => {
    const product = await emptyProduct();
    await receive([[product, 7]]);
    await Product.updateOne({ _id: product._id }, { stock: 99 });

    const report = await reconcileStock();
    expect(report.mismatches).toContainEqual(
      expect.objectContaining({ product: String(product._id), cached: 99, ledger: 7 }),
    );
    await reconcileStock({ fix: true });
    expect(await stockOf(product)).toBe(7);
  });

  it('only uses the counter inside a committed transaction', async () => {
    const before = (await Counter.findById('stock_in').lean())?.seq ?? 0;
    await receive([]).expect(400);
    expect((await Counter.findById('stock_in').lean())?.seq ?? 0).toBe(before);
  });
});

describe('reading the ledger', () => {
  it('filters movements by product and type', async () => {
    const product = await emptyProduct();
    await receive([[product, 4]]);
    await admin.agent
      .post('/api/v1/stock/adjustments')
      .send({ product: String(product._id), reason: 'damaged', quantity: 1 });

    const all = await admin.agent.get(`/api/v1/stock/movements?product=${product._id}`).expect(200);
    expect(all.body.total).toBe(2);
    expect(all.body.data[0]).toMatchObject({
      type: 'adjustment',
      product: { id: String(product._id) },
    });
    expect(all.body.data[0]).toHaveProperty('unitCost');

    const ins = await admin.agent.get(
      `/api/v1/stock/movements?product=${product._id}&type=stock_in`,
    );
    expect(ins.body.total).toBe(1);

    const today = new Date().toISOString().slice(0, 10);
    const dated = await admin.agent.get(
      `/api/v1/stock/movements?product=${product._id}&from=${today}&to=${today}`,
    );
    expect(dated.body.total).toBe(2);
  });

  it('shows staff the product movement history without cost', async () => {
    const product = await emptyProduct();
    await receive([[product, 4, 777]]);
    const staffView = await staff.agent
      .get(`/api/v1/products/${product._id}/movements`)
      .expect(200);
    expect(staffView.body.data).toHaveLength(1);
    expect(findCostFields(staffView.body)).toEqual([]);

    const adminView = await admin.agent.get(`/api/v1/products/${product._id}/movements`);
    expect(adminView.body.data[0].unitCost).toBe(777);
  });

  it('lists low stock and counts it for the sidebar badge', async () => {
    const low = await emptyProduct({ name: 'Low stock check', reorderLevel: 5 });
    await receive([[low, 2]]);
    const res = await admin.agent.get('/api/v1/stock/low?limit=200').expect(200);
    expect(res.body.data.map((p) => p.id)).toContain(String(low._id));

    const summary = await admin.agent.get('/api/v1/stock/summary').expect(200);
    expect(summary.body.data.lowStock).toBeGreaterThanOrEqual(1);
  });
});
