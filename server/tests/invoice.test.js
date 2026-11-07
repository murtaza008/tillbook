import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Customer } from '#src/models/Customer.js';
import { Sale } from '#src/models/Sale.js';
import { Settings } from '#src/models/Settings.js';
import { serializeSale } from '#src/serializers/sale.js';
import { safeTimeZone } from '#src/lib/time.js';
import { buildInvoiceModel } from '#src/services/invoice.service.js';
import { getSettings } from '#src/services/settings.service.js';
import { app, createProduct, findCostFields, signInAs, useTestDb } from './helpers.js';

useTestDb();

// 1×1 transparent PNG.
const PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

let admin;
let staff;

beforeAll(async () => {
  admin = await signInAs('admin');
  staff = await signInAs('staff');
});

afterAll(() => Settings.deleteMany({}));

async function makeSale(lineCount = 2, extra = {}) {
  const lines = [];
  for (let i = 0; i < lineCount; i += 1) {
    const product = await createProduct({ name: `Invoice item ${i + 1}`, sellingPrice: 1250 });
    lines.push({ product: String(product._id), quantity: 1 + (i % 3) });
  }
  const res = await staff.agent
    .post('/api/v1/sales')
    .send({ lines, paymentMethod: 'card', ...extra })
    .expect(201);
  return res.body.data;
}

/** Supertest: collect a binary body into a Buffer. */
const binary = (res, cb) => {
  const chunks = [];
  res.on('data', (c) => chunks.push(c));
  res.on('end', () => cb(null, Buffer.concat(chunks)));
};

const pageCount = (pdf) => (pdf.toString('latin1').match(/\/Type \/Page\b/g) ?? []).length;

describe('GET /sales/:id/invoice.pdf', () => {
  it('downloads an A4 PDF named after the invoice, for staff too', async () => {
    const sale = await makeSale();
    const res = await staff.agent
      .get(`/api/v1/sales/${sale.id}/invoice.pdf?tz=Asia/Karachi`)
      .buffer(true)
      .parse(binary)
      .expect(200);

    expect(res.headers['content-type']).toBe('application/pdf');
    expect(res.headers['content-disposition']).toBe(`attachment; filename="${sale.invoiceNo}.pdf"`);
    expect(res.headers['cache-control']).toBe('private, no-store');
    const pdf = res.body;
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
    expect(pdf.toString('latin1').trimEnd().endsWith('%%EOF')).toBe(true);
    expect(pageCount(pdf)).toBe(1);
    expect(pdf.toString('latin1')).toContain('/MediaBox [0 0 595.28 841.89]');
  });

  it('breaks long invoices across pages', async () => {
    const sale = await makeSale(45);
    const res = await admin.agent
      .get(`/api/v1/sales/${sale.id}/invoice.pdf`)
      .buffer(true)
      .parse(binary)
      .expect(200);
    expect(pageCount(res.body)).toBeGreaterThanOrEqual(2);
  });

  it('embeds the shop logo when one is set', async () => {
    await getSettings();
    await Settings.updateOne({ _id: 'shop' }, { $set: { logoUrl: PNG } });
    try {
      const sale = await makeSale(1);
      const res = await staff.agent
        .get(`/api/v1/sales/${sale.id}/invoice.pdf`)
        .buffer(true)
        .parse(binary)
        .expect(200);
      expect(res.body.toString('latin1')).toContain('/Subtype /Image');
    } finally {
      await Settings.updateOne({ _id: 'shop' }, { $set: { logoUrl: '' } });
    }
  });

  it('answers 404 for an unknown sale and 401 when signed out', async () => {
    await staff.agent.get('/api/v1/sales/0123456789abcdef01234567/invoice.pdf').expect(404);
    const sale = await makeSale(1);
    await request(app).get(`/api/v1/sales/${sale.id}/invoice.pdf`).expect(401);
  });
});

describe('invoice content', () => {
  it('has the shop, customer, lines and totals, and never cost or profit', async () => {
    const customer = await Customer.create({
      name: 'Priya Natarajan',
      phone: '+1 555 0142',
      email: 'priya@example.com',
    });
    const sale = await makeSale(2, {
      customer: String(customer._id),
      cartDiscount: { type: 'percent', value: 10 },
    });
    const doc = await Sale.findById(sale.id).lean();
    const settings = { ...(await getSettings()), address: '14 Market Street', phone: '555-0100' };

    // Even if handed the admin view by mistake, nothing about cost reaches the model.
    const model = buildInvoiceModel(serializeSale(doc, 'staff'), settings, {
      customer,
      timeZone: 'UTC',
    });
    expect(findCostFields(model)).toEqual([]);
    expect(model).toMatchObject({
      shop: { name: 'Northside Electronics', address: '14 Market Street', phone: '555-0100' },
      invoiceNo: sale.invoiceNo,
      payment: 'Card',
      customer: { name: 'Priya Natarajan', email: 'priya@example.com' },
      total: '$33.75',
    });
    expect(model.lines[1]).toMatchObject({
      name: 'Invoice item 2',
      quantity: '2',
      unitPrice: '$12.50',
      amount: '$25.00',
    });
    expect(model.totals).toEqual([
      ['Subtotal', '$37.50'],
      ['Discount (10%)', '-$3.75'],
    ]);
    expect(model.paid).toEqual([['Paid by card', '$33.75']]);
  });

  it('shows the date in the reader’s time zone and falls back to UTC', () => {
    const sale = {
      invoiceNo: 'INV-000009',
      createdAt: '2026-11-07T20:30:00.000Z',
      lines: [],
      subtotal: 0,
      total: 0,
      paymentMethod: 'cash',
      amountTendered: 0,
      change: 0,
      cashier: { name: 'Daniel' },
    };
    const settings = { shopName: 'Shop', currency: 'USD' };
    expect(buildInvoiceModel(sale, settings, { timeZone: 'Asia/Karachi' }).date).toBe(
      'Nov 8, 2026, 1:30 AM',
    );
    expect(buildInvoiceModel(sale, settings, { timeZone: 'Not/AZone' }).date).toBe(
      'Nov 7, 2026, 8:30 PM',
    );
    expect(safeTimeZone('Europe/London')).toBe('Europe/London');
    expect(safeTimeZone('nope')).toBeNull();
  });
});
