import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { ActivityLog } from '#src/models/ActivityLog.js';
import { PriceChange } from '#src/models/PriceChange.js';
import { Product } from '#src/models/Product.js';
import {
  app,
  createCategory,
  createProduct,
  findCostFields,
  signInAs,
  useTestDb,
} from './helpers.js';

useTestDb();

let admin;
let staff;
let cables;

beforeAll(async () => {
  admin = await signInAs('admin');
  staff = await signInAs('staff');
  cables = await createCategory('Cables');
});

const newProduct = (overrides = {}) => ({
  name: 'USB-C to USB-C cable 1m',
  sku: 'cbl-usbc-1m',
  barcode: '8901000000011',
  category: String(cables._id),
  brand: 'Voltra',
  buyingPrice: 350,
  sellingPrice: 899,
  reorderLevel: 10,
  ...overrides,
});

describe('role-aware product responses', () => {
  it('never sends cost or margin to staff, in any product endpoint', async () => {
    const product = await createProduct({ name: 'Visibility check', buyingPrice: 1234 });
    await product.updateOne({ sellingPrice: 2000 });
    await admin.agent.patch(`/api/v1/products/${product._id}`).send({ buyingPrice: 1300 });

    const responses = await Promise.all([
      staff.agent.get('/api/v1/products'),
      staff.agent.get('/api/v1/products?q=visibility'),
      staff.agent.get(`/api/v1/products/${product._id}`),
      staff.agent.get(`/api/v1/products/${product._id}/price-history`),
      staff.agent.get('/api/v1/categories'),
    ]);
    for (const res of responses) {
      expect(res.status).toBe(200);
      expect(findCostFields(res.body)).toEqual([]);
    }
    // The history did record a cost change; staff just can't see it.
    const history = responses[3].body.data;
    expect(history.length).toBeGreaterThan(0);
  });

  it('gives admins buying price and margin', async () => {
    const product = await createProduct({ buyingPrice: 600, sellingPrice: 1000 });
    const res = await admin.agent.get(`/api/v1/products/${product._id}`).expect(200);
    expect(res.body.data).toMatchObject({ buyingPrice: 600, marginPercent: 40 });
  });

  it('refuses to sort by cost for staff (order would leak it)', async () => {
    await staff.agent.get('/api/v1/products?sort=buyingPrice').expect(400);
    await admin.agent.get('/api/v1/products?sort=-buyingPrice').expect(200);
  });
});

describe('POST /products', () => {
  it('creates a product with zero stock, a price history row and an activity entry', async () => {
    const res = await admin.agent
      .post('/api/v1/products')
      .send(newProduct({ stock: 999 }))
      .expect(201);
    const product = res.body.data;
    expect(product).toMatchObject({
      sku: 'CBL-USBC-1M',
      stock: 0,
      stockStatus: 'out',
      category: { id: String(cables._id), name: 'Cables' },
    });

    expect(await PriceChange.countDocuments({ product: product.id })).toBe(1);
    const log = await ActivityLog.findOne({ entityId: product.id }).lean();
    expect(log).toMatchObject({ action: 'create', entity: 'product', label: product.name });
    expect(log.changes.after).toMatchObject({ sku: 'CBL-USBC-1M', buyingPrice: 350 });
  });

  it('is admin-only', async () => {
    await staff.agent
      .post('/api/v1/products')
      .send(newProduct({ sku: 'STAFF-1' }))
      .expect(403);
  });

  it('rejects duplicate SKU and barcode with field errors', async () => {
    const existing = await createProduct({ sku: 'DUP-SKU', barcode: '1111222233334' });
    const sku = await admin.agent
      .post('/api/v1/products')
      .send(newProduct({ sku: 'dup-sku', barcode: '' }))
      .expect(409);
    expect(sku.body.error.fields).toEqual({ sku: 'Already in use' });
    expect(sku.body.error.message).toContain(existing.name);

    const barcode = await admin.agent
      .post('/api/v1/products')
      .send(newProduct({ sku: 'OTHER-SKU', barcode: '1111222233334' }))
      .expect(409);
    expect(barcode.body.error.fields).toEqual({ barcode: 'Already in use' });
  });

  it('allows any number of products without a barcode', async () => {
    await admin.agent
      .post('/api/v1/products')
      .send(newProduct({ sku: 'NOBAR-1', barcode: '' }))
      .expect(201);
    await admin.agent
      .post('/api/v1/products')
      .send(newProduct({ sku: 'NOBAR-2', barcode: '' }))
      .expect(201);
  });

  it('validates money as whole cents and requires a real category', async () => {
    const res = await admin.agent
      .post('/api/v1/products')
      .send(newProduct({ sku: 'BAD-1', sellingPrice: 8.99 }))
      .expect(400);
    expect(res.body.error.fields).toHaveProperty('sellingPrice');

    const missing = await admin.agent
      .post('/api/v1/products')
      .send(newProduct({ sku: 'BAD-2', category: '64b7f0f0f0f0f0f0f0f0f0f0' }))
      .expect(400);
    expect(missing.body.error.fields).toEqual({ category: 'Category not found' });
  });
});

describe('PATCH /products/:id', () => {
  it('records price changes in history and the changed fields in the log', async () => {
    const product = await createProduct({ buyingPrice: 500, sellingPrice: 1000 });
    await admin.agent
      .patch(`/api/v1/products/${product._id}`)
      .send({ sellingPrice: 1200, name: product.name })
      .expect(200);

    const history = await admin.agent.get(`/api/v1/products/${product._id}/price-history`);
    expect(history.body.data[0]).toMatchObject({
      sellingPrice: 1200,
      previousSellingPrice: 1000,
      buyingPrice: 500,
    });
    const log = await ActivityLog.findOne({ entityId: product._id, action: 'update' }).lean();
    expect(log.changes).toEqual({ before: { sellingPrice: 1000 }, after: { sellingPrice: 1200 } });
  });

  it('does not record history when prices did not change', async () => {
    const product = await createProduct({ active: false, barcode: '5555000011112' });
    const res = await admin.agent
      .patch(`/api/v1/products/${product._id}`)
      .send({ brand: 'Ankora' })
      .expect(200);
    // A partial update must not reset other fields to their defaults.
    expect(res.body.data).toMatchObject({ active: false, barcode: '5555000011112' });
    expect(await PriceChange.countDocuments({ product: product._id })).toBe(0);
  });

  it('ignores attempts to set stock directly', async () => {
    const product = await createProduct({ stock: 7 });
    const res = await admin.agent
      .patch(`/api/v1/products/${product._id}`)
      .send({ stock: 500, brand: 'X' })
      .expect(200);
    expect(res.body.data.stock).toBe(7);
  });

  it('is admin-only', async () => {
    const product = await createProduct();
    await staff.agent
      .patch(`/api/v1/products/${product._id}`)
      .send({ sellingPrice: 1 })
      .expect(403);
  });
});

describe('soft delete', () => {
  it('hides the product, keeps it readable, and can be undone', async () => {
    const product = await createProduct({ name: 'Delete me cable' });
    await admin.agent.delete(`/api/v1/products/${product._id}`).expect(204);

    const list = await admin.agent.get('/api/v1/products?q=delete%20me').expect(200);
    expect(list.body.total).toBe(0);
    const deleted = await admin.agent.get('/api/v1/products?status=deleted&q=delete%20me');
    expect(deleted.body.total).toBe(1);

    const detail = await staff.agent.get(`/api/v1/products/${product._id}`).expect(200);
    expect(detail.body.data.deletedAt).toBeTruthy();
    expect(await Product.countDocuments({ _id: product._id })).toBe(1);

    await admin.agent.post(`/api/v1/products/${product._id}/restore`).expect(200);
    const restored = await admin.agent.get('/api/v1/products?q=delete%20me');
    expect(restored.body.total).toBe(1);

    const actions = await ActivityLog.find({ entityId: product._id }).distinct('action');
    expect(actions.sort()).toEqual(['delete', 'restore']);
  });

  it('blocks editing a deleted product and reusing its SKU', async () => {
    const product = await createProduct({ sku: 'GONE-1' });
    await admin.agent.delete(`/api/v1/products/${product._id}`).expect(204);
    await admin.agent.patch(`/api/v1/products/${product._id}`).send({ brand: 'X' }).expect(409);
    const res = await admin.agent
      .post('/api/v1/products')
      .send(newProduct({ sku: 'GONE-1', barcode: '' }))
      .expect(409);
    expect(res.body.error.message).toMatch(/deleted product/);
  });

  it('does not let staff list deleted products', async () => {
    const product = await createProduct({ name: 'Staff hidden deleted' });
    await admin.agent.delete(`/api/v1/products/${product._id}`);
    const res = await staff.agent.get('/api/v1/products?status=deleted&q=staff%20hidden');
    expect(res.body.total).toBe(0);
  });
});

describe('GET /products filters', () => {
  it('filters by stock status, category and search', async () => {
    const cat = await createCategory('Filter test');
    const category = cat._id;
    await createProduct({ category, name: 'F out', stock: 0, reorderLevel: 5 });
    await createProduct({ category, name: 'F low', stock: 3, reorderLevel: 5 });
    await createProduct({
      category,
      name: 'F in',
      stock: 30,
      reorderLevel: 5,
      barcode: '7777000011112',
    });

    const get = (qs) => admin.agent.get(`/api/v1/products?category=${category}&${qs}`);
    const names = (res) => res.body.data.map((p) => p.name).sort();

    expect(names(await get('stock=out'))).toEqual(['F out']);
    expect(names(await get('stock=low'))).toEqual(['F low']);
    expect(names(await get('stock=in'))).toEqual(['F in']);
    expect(names(await get('q=7777000011112'))).toEqual(['F in']);
    expect((await get('')).body.total).toBe(3);
  });

  it('requires sign-in', async () => {
    await request(app).get('/api/v1/products').expect(401);
  });
});
