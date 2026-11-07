import crypto from 'node:crypto';
import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { ActivityLog } from '#src/models/ActivityLog.js';
import { Counter } from '#src/models/Counter.js';
import { Customer } from '#src/models/Customer.js';
import { Product } from '#src/models/Product.js';
import { Sale } from '#src/models/Sale.js';
import { Settings } from '#src/models/Settings.js';
import { StockMovement } from '#src/models/StockMovement.js';
import { app, createProduct, findCostFields, signInAs, useTestDb } from './helpers.js';

useTestDb();

let admin;
let staff;

beforeAll(async () => {
  admin = await signInAs('admin');
  staff = await signInAs('staff');
});

const line = (product, quantity = 1, extra = {}) => ({
  product: String(product._id),
  quantity,
  ...extra,
});

function sell(agent, lines, overrides = {}) {
  return agent.post('/api/v1/sales').send({
    lines,
    paymentMethod: 'card',
    ...overrides,
  });
}

const stockOf = async (product) => (await Product.findById(product._id).lean()).stock;
const invoiceSeq = async () => (await Counter.findById('invoice').lean())?.seq ?? 0;

/** Everything a sale can write, so tests can prove a failed sale wrote nothing. */
async function snapshot(products) {
  return {
    sales: await Sale.countDocuments(),
    movements: await StockMovement.countDocuments({ type: 'sale' }),
    activity: await ActivityLog.countDocuments({ entity: 'sale' }),
    invoiceSeq: await invoiceSeq(),
    stock: await Promise.all(products.map(stockOf)),
  };
}

describe('POST /sales', () => {
  it('saves the sale, takes the stock and numbers invoices in sequence', async () => {
    const cable = await createProduct({ sellingPrice: 899, buyingPrice: 350, stock: 10 });
    const charger = await createProduct({ sellingPrice: 4499, buyingPrice: 2100, stock: 3 });

    const first = await sell(staff.agent, [line(cable, 2), line(charger, 1)]).expect(201);
    const second = await sell(staff.agent, [line(cable, 1)]).expect(201);

    const sale = first.body.data;
    expect(sale.invoiceNo).toMatch(/^INV-\d{6}$/);
    const n = Number(sale.invoiceNo.slice(4));
    expect(second.body.data.invoiceNo).toBe(`INV-${String(n + 1).padStart(6, '0')}`);
    expect(sale).toMatchObject({
      subtotal: 2 * 899 + 4499,
      discountTotal: 0,
      total: 2 * 899 + 4499,
      itemCount: 3,
      paymentMethod: 'card',
      amountTendered: 2 * 899 + 4499,
      change: 0,
      status: 'completed',
      cashier: { name: staff.user.name },
    });

    expect(await stockOf(cable)).toBe(7);
    expect(await stockOf(charger)).toBe(2);

    const movements = await StockMovement.find({ refType: 'Sale', refId: sale.id }).lean();
    expect(movements.map((m) => [String(m.product), m.quantity, m.refLabel, m.unitCost])).toEqual(
      expect.arrayContaining([
        [String(cable._id), -2, sale.invoiceNo, 350],
        [String(charger._id), -1, sale.invoiceNo, 2100],
      ]),
    );

    const log = await ActivityLog.findOne({ entity: 'sale', entityId: sale.id }).lean();
    expect(log).toMatchObject({ action: 'create', label: sale.invoiceNo });
    expect(log.changes.after).toMatchObject({ items: 3, total: sale.total });
  });

  it('prices from the database, applies discounts and tax, and snapshots cost', async () => {
    await Settings.updateOne({ _id: 'shop' }, { $set: { taxRate: 8.25 } }, { upsert: true });
    try {
      const a = await createProduct({ sellingPrice: 899, buyingPrice: 350 });
      const b = await createProduct({ sellingPrice: 4499, buyingPrice: 2100 });

      const res = await sell(
        admin.agent,
        [line(a, 2, { discount: { type: 'percent', value: 10 } }), line(b, 1)],
        { cartDiscount: { type: 'amount', value: 500 }, expectedTotal: 6080 },
      ).expect(201);

      const sale = res.body.data;
      expect(sale).toMatchObject({
        subtotal: 6297,
        lineDiscountTotal: 180,
        cartDiscountAmount: 500,
        discountTotal: 680,
        taxRate: 8.25,
        taxTotal: 463,
        total: 6080,
        costTotal: 2 * 350 + 2100,
        profit: 6080 - 463 - 2800,
      });
      expect(sale.lines[0]).toMatchObject({
        unitPrice: 899,
        unitCost: 350,
        lineDiscount: 180,
        lineTotal: 1618,
        discount: { type: 'percent', value: 10 },
      });
      const shares = sale.lines.reduce((sum, l) => sum + l.cartDiscountShare, 0);
      expect(shares).toBe(500);

      // Changing the product later never rewrites the invoice.
      await Product.updateOne({ _id: a._id }, { $set: { sellingPrice: 1299, buyingPrice: 600 } });
      const reread = await admin.agent.get(`/api/v1/sales/${sale.id}`).expect(200);
      expect(reread.body.data.lines[0]).toMatchObject({ unitPrice: 899, unitCost: 350 });
      expect(reread.body.data.profit).toBe(sale.profit);
    } finally {
      await Settings.updateOne({ _id: 'shop' }, { $set: { taxRate: 0 } });
    }
  });

  it('works out change for cash and refuses too little cash', async () => {
    const product = await createProduct({ sellingPrice: 2450 });
    const short = await sell(staff.agent, [line(product)], {
      paymentMethod: 'cash',
      amountTendered: 2000,
    }).expect(400);
    expect(short.body.error.fields.amountTendered).toMatch(/At least \$24\.50/);

    const ok = await sell(staff.agent, [line(product)], {
      paymentMethod: 'cash',
      amountTendered: 3000,
    }).expect(201);
    expect(ok.body.data).toMatchObject({ total: 2450, amountTendered: 3000, change: 550 });
  });

  it('ignores any amount tendered for card and bank transfer', async () => {
    const product = await createProduct({ sellingPrice: 1000 });
    const res = await sell(staff.agent, [line(product)], {
      paymentMethod: 'bank_transfer',
      amountTendered: 99999,
    }).expect(201);
    expect(res.body.data).toMatchObject({ amountTendered: 1000, change: 0 });
  });

  it('refuses overselling with a clear message and saves nothing', async () => {
    const product = await createProduct({ name: 'Braided cable 2m', stock: 2 });
    const before = await snapshot([product]);

    const res = await sell(staff.agent, [line(product, 3)]).expect(409);
    expect(res.body.error).toMatchObject({
      code: 'INSUFFICIENT_STOCK',
      message: 'Only 2 of “Braided cable 2m” left in stock. Lower the quantity and try again.',
      details: { productId: String(product._id), available: 2, requested: 3 },
    });
    expect(await snapshot([product])).toEqual(before);
  });

  it('writes nothing at all when one line of a sale fails', async () => {
    const plenty = await createProduct({ stock: 50 });
    const scarce = await createProduct({ name: 'Last earbuds', stock: 0 });
    const before = await snapshot([plenty, scarce]);

    const res = await sell(staff.agent, [line(plenty, 5), line(scarce, 1)]).expect(409);
    expect(res.body.error.message).toBe(
      '“Last earbuds” is out of stock. Remove it from the sale to continue.',
    );
    // The first line's stock was taken inside the transaction, then rolled back.
    expect(await snapshot([plenty, scarce])).toEqual(before);
  });

  it('lets only one of two tills sell the last unit', async () => {
    const product = await createProduct({ stock: 1 });
    const results = await Promise.all([
      sell(staff.agent, [line(product)]),
      sell(admin.agent, [line(product)]),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(await stockOf(product)).toBe(0);
    expect(await Sale.countDocuments({ 'lines.product': product._id })).toBe(1);
  });

  it('refuses the sale when prices changed since the cart was built', async () => {
    const product = await createProduct({ sellingPrice: 1500, stock: 5 });
    const before = await snapshot([product]);
    const res = await sell(staff.agent, [line(product, 2)], { expectedTotal: 2000 }).expect(409);
    expect(res.body.error.code).toBe('PRICE_CHANGED');
    expect(res.body.error.details).toMatchObject({
      expectedTotal: 2000,
      total: 3000,
      prices: [{ productId: String(product._id), sellingPrice: 1500 }],
    });
    expect(await snapshot([product])).toEqual(before);
  });

  it('never charges twice for the same checkout', async () => {
    const product = await createProduct({ stock: 10 });
    const clientId = crypto.randomUUID();

    const first = await sell(staff.agent, [line(product, 2)], { clientId }).expect(201);
    const retry = await sell(staff.agent, [line(product, 2)], { clientId }).expect(200);
    expect(retry.body.replayed).toBe(true);
    expect(retry.body.data.invoiceNo).toBe(first.body.data.invoiceNo);

    // Even when both requests arrive at the same moment.
    const raceId = crypto.randomUUID();
    const raced = await Promise.all([
      sell(staff.agent, [line(product, 1)], { clientId: raceId }),
      sell(staff.agent, [line(product, 1)], { clientId: raceId }),
    ]);
    expect(raced.map((r) => r.status).sort()).toEqual([200, 201]);
    expect(raced[0].body.data.invoiceNo).toBe(raced[1].body.data.invoiceNo);

    expect(await stockOf(product)).toBe(10 - 2 - 1);
  });

  it('refuses deleted and inactive products', async () => {
    const deleted = await createProduct({ deletedAt: new Date() });
    const inactive = await createProduct({ name: 'Old adapter', active: false });

    const a = await sell(staff.agent, [line(deleted)]).expect(400);
    expect(a.body.error.fields['lines.0.product']).toBe('Product not found or deleted');
    const b = await sell(staff.agent, [line(inactive)]).expect(400);
    expect(b.body.error.message).toBe('“Old adapter” is inactive and can’t be sold.');
  });

  it('validates the request', async () => {
    const product = await createProduct();
    await sell(staff.agent, []).expect(400);
    await sell(staff.agent, [line(product, 0)]).expect(400);
    await sell(staff.agent, [line(product), line(product)]).expect(400);
    await sell(staff.agent, [line(product)], { paymentMethod: 'cheque' }).expect(400);
    const cash = await sell(staff.agent, [line(product)], { paymentMethod: 'cash' }).expect(400);
    expect(cash.body.error.fields.amountTendered).toBe('Enter the amount received');
    await request(app).post('/api/v1/sales').send({}).expect(401);
  });

  it('links a customer, and refuses one that no longer exists', async () => {
    const product = await createProduct();
    const customer = await Customer.create({ name: 'Priya Natarajan', phone: '+1 555 0142' });
    const gone = await Customer.create({ name: 'Gone', deletedAt: new Date() });

    const res = await sell(staff.agent, [line(product)], {
      customer: String(customer._id),
    }).expect(201);
    expect(res.body.data.customer).toEqual({
      id: String(customer._id),
      name: 'Priya Natarajan',
      phone: '+1 555 0142',
    });

    const bad = await sell(staff.agent, [line(product)], { customer: String(gone._id) }).expect(
      400,
    );
    expect(bad.body.error.fields.customer).toBe('Customer not found');
  });
});

describe('what staff can see', () => {
  it('never returns cost or profit to staff, but does to admins', async () => {
    const product = await createProduct({ sellingPrice: 1000, buyingPrice: 400 });

    const created = await sell(staff.agent, [line(product, 2)]).expect(201);
    expect(findCostFields(created.body)).toEqual([]);

    const read = await staff.agent.get(`/api/v1/sales/${created.body.data.id}`).expect(200);
    expect(findCostFields(read.body)).toEqual([]);

    const asAdmin = await admin.agent.get(`/api/v1/sales/${created.body.data.id}`).expect(200);
    expect(asAdmin.body.data).toMatchObject({ costTotal: 800, profit: 1200 });
    expect(asAdmin.body.data.lines[0]).toMatchObject({ unitCost: 400, profit: 1200 });
  });

  it('lists a product’s last sales, with profit for admins only', async () => {
    const product = await createProduct({ sellingPrice: 1000, buyingPrice: 400, stock: 50 });
    const other = await createProduct();
    await sell(staff.agent, [line(product, 2), line(other)]).expect(201);
    const latest = await sell(staff.agent, [line(product, 1)]).expect(201);

    const asStaff = await staff.agent.get(`/api/v1/products/${product._id}/sales`).expect(200);
    expect(findCostFields(asStaff.body)).toEqual([]);
    expect(asStaff.body.data.map((s) => [s.invoiceNo, s.quantity])).toEqual([
      [latest.body.data.invoiceNo, 1],
      [expect.any(String), 2],
    ]);
    expect(asStaff.body.data[0]).toMatchObject({
      product: String(product._id),
      unitPrice: 1000,
      lineTotal: 1000,
      cashierName: staff.user.name,
    });

    const asAdmin = await admin.agent.get(`/api/v1/products/${product._id}/sales`).expect(200);
    expect(asAdmin.body.data[1]).toMatchObject({ quantity: 2, unitCost: 400, profit: 1200 });
  });

  it('keeps cost out of error details too', async () => {
    const product = await createProduct({ stock: 0 });
    const res = await sell(staff.agent, [line(product)]).expect(409);
    expect(findCostFields(res.body)).toEqual([]);
  });
});

describe('GET /pos/catalog', () => {
  it('lists sellable products without cost, for any role', async () => {
    const sellable = await createProduct({ name: 'Catalog sellable' });
    const inactive = await createProduct({ active: false });
    const deleted = await createProduct({ deletedAt: new Date() });

    for (const { agent } of [staff, admin]) {
      const res = await agent.get('/api/v1/pos/catalog').expect(200);
      expect(findCostFields(res.body)).toEqual([]);
      const ids = res.body.data.products.map((p) => p.id);
      expect(ids).toContain(String(sellable._id));
      expect(ids).not.toContain(String(inactive._id));
      expect(ids).not.toContain(String(deleted._id));
      expect(res.body.data.products.find((p) => p.id === String(sellable._id))).toMatchObject({
        name: 'Catalog sellable',
        sku: sellable.sku,
        sellingPrice: 1000,
        stock: 20,
      });
      expect(res.body.data.categories.length).toBeGreaterThan(0);
    }
  });

  it('answers 304 when nothing changed', async () => {
    const first = await staff.agent.get('/api/v1/pos/catalog').expect(200);
    expect(first.headers['cache-control']).toBe('private, no-cache');
    await staff.agent
      .get('/api/v1/pos/catalog')
      .set('If-None-Match', first.headers.etag)
      .expect(304);
  });
});

describe('customers at the till', () => {
  it('lets staff search and quick-create customers', async () => {
    const res = await staff.agent
      .post('/api/v1/customers')
      .send({ name: 'Marcus Webb', phone: '+1 (555) 019-2834' })
      .expect(201);
    expect(res.body.data).toMatchObject({ name: 'Marcus Webb', email: '', notes: '' });

    const byName = await staff.agent.get('/api/v1/customers?q=marcus').expect(200);
    expect(byName.body.data.map((c) => c.name)).toContain('Marcus Webb');
    // Phone digits match whatever the formatting.
    const byPhone = await staff.agent.get('/api/v1/customers?q=5550192').expect(200);
    expect(byPhone.body.data.map((c) => c.name)).toContain('Marcus Webb');

    const log = await ActivityLog.findOne({ entity: 'customer', entityId: res.body.data.id });
    expect(log.changes.after).toMatchObject({ name: 'Marcus Webb' });
  });

  it('refuses a second customer with the same phone number', async () => {
    await staff.agent
      .post('/api/v1/customers')
      .send({ name: 'Lena Ortiz', phone: '555-0177-123' })
      .expect(201);
    const dup = await staff.agent
      .post('/api/v1/customers')
      .send({ name: 'L. Ortiz', phone: '(555) 0177 123' })
      .expect(409);
    expect(dup.body.error.fields.phone).toBe('Already used by Lena Ortiz');
  });
});

describe('GET /settings', () => {
  it('gives every signed-in user the shop basics', async () => {
    const res = await staff.agent.get('/api/v1/settings').expect(200);
    expect(res.body.data).toMatchObject({ currency: 'USD', shopName: expect.any(String) });
    expect(res.body.data.taxRate).toBeTypeOf('number');
  });
});
