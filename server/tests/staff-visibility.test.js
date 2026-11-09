import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { Customer } from '#src/models/Customer.js';
import { Product } from '#src/models/Product.js';
import { Return } from '#src/models/Return.js';
import { Sale } from '#src/models/Sale.js';
import { resetDemo } from '#src/services/demo.service.js';
import { app, findCostFields, useTestDb } from './helpers.js';

useTestDb();

/**
 * The rule that matters most: staff never see buying prices, unit cost, profit or margin.
 * With the full demo shop loaded (sales, returns, customers, price history), call every
 * endpoint a staff member can reach and scan every response, at any depth.
 */
let staff;
let ids;

beforeAll(async () => {
  await resetDemo();
  staff = request.agent(app);
  await staff.post('/api/v1/auth/demo').send({ role: 'staff' }).expect(200);

  const returned = await Return.findOne().lean();
  ids = {
    product: String((await Product.findOne({ deletedAt: null }).lean())._id),
    sale: String(returned.sale),
    return: String(returned._id),
    customer: String((await Customer.findOne().lean())._id),
  };
}, 60_000);

const STAFF_ENDPOINTS = () => [
  '/api/v1/auth/me',
  '/api/v1/settings',
  '/api/v1/categories',
  '/api/v1/products?limit=100',
  '/api/v1/products?limit=100&stock=low',
  '/api/v1/products/brands',
  `/api/v1/products/${ids.product}`,
  `/api/v1/products/${ids.product}/price-history`,
  `/api/v1/products/${ids.product}/movements`,
  `/api/v1/products/${ids.product}/sales`,
  '/api/v1/pos/catalog',
  '/api/v1/sales?limit=100',
  '/api/v1/sales?limit=100&status=partially_returned',
  `/api/v1/sales/${ids.sale}`,
  '/api/v1/sales/cashiers',
  '/api/v1/returns?limit=100',
  `/api/v1/returns/${ids.return}`,
  '/api/v1/customers?limit=100&sort=-totalSpent',
  `/api/v1/customers/${ids.customer}`,
];

const ADMIN_ONLY = [
  '/api/v1/dashboard',
  '/api/v1/reports/sales?from=2026-01-01&to=2026-01-31',
  '/api/v1/reports/products?from=2026-01-01&to=2026-01-31',
  '/api/v1/reports/sales.xlsx?from=2026-01-01&to=2026-01-31',
  '/api/v1/stock/summary',
  '/api/v1/stock/low',
  '/api/v1/stock/movements',
  '/api/v1/stock/receipts',
  '/api/v1/stock/reconcile',
  '/api/v1/activity',
  '/api/v1/users',
];

describe('what staff can see across the whole app', () => {
  it('never includes cost, profit or margin in any response', async () => {
    for (const url of STAFF_ENDPOINTS()) {
      const res = await staff.get(url);
      expect(res.status, url).toBe(200);
      expect(findCostFields(res.body), url).toEqual([]);
    }
  });

  it('has real data to check (the sweep isn’t passing on empty lists)', async () => {
    const sales = await staff.get('/api/v1/sales?limit=100').expect(200);
    expect(sales.body.total).toBeGreaterThan(1000);
    const sale = await staff.get(`/api/v1/sales/${ids.sale}`).expect(200);
    expect(sale.body.data.returns.length).toBeGreaterThan(0);
    const history = await staff.get(`/api/v1/products/${ids.product}/price-history`).expect(200);
    expect(history.body.data.length).toBeGreaterThan(0);
  });

  it('refuses every admin-only endpoint', async () => {
    for (const url of ADMIN_ONLY) {
      const res = await staff.get(url);
      expect(res.status, url).toBe(403);
    }
  });

  it('won’t sort by cost (the order would give it away)', async () => {
    await staff.get('/api/v1/products?sort=buyingPrice').expect(400);
    await staff.get('/api/v1/products?sort=-buyingPrice').expect(400);
  });

  it('keeps cost out of what staff create, too', async () => {
    const product = await Product.findOne({ deletedAt: null, stock: { $gt: 2 } }).lean();
    const sale = await staff
      .post('/api/v1/sales')
      .send({ lines: [{ product: String(product._id), quantity: 2 }], paymentMethod: 'card' })
      .expect(201);
    expect(findCostFields(sale.body)).toEqual([]);

    const ret = await staff
      .post(`/api/v1/sales/${sale.body.data.id}/returns`)
      .send({
        lines: [{ product: String(product._id), quantity: 1 }],
        reason: 'damaged',
        refundMethod: 'card',
      })
      .expect(201);
    expect(findCostFields(ret.body)).toEqual([]);

    const invoice = await staff.get(`/api/v1/sales/${sale.body.data.id}`).expect(200);
    expect(findCostFields(invoice.body)).toEqual([]);
    expect(await Sale.countDocuments({ _id: sale.body.data.id })).toBe(1);
  });
});
