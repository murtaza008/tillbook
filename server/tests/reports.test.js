import ExcelJS from 'exceljs';
import mongoose from 'mongoose';
import { beforeAll, describe, expect, it } from 'vitest';
import { Return } from '#src/models/Return.js';
import { Sale } from '#src/models/Sale.js';
import { dashboard } from '#src/services/reports.service.js';
import { createProduct, signInAs, useTestDb } from './helpers.js';

useTestDb();

let admin;
let staff;
let product;
let saleA;
let saleB;

// Move a document's createdAt (timestamps can't be changed through Mongoose updates).
const backdate = (model, id, iso) =>
  model.collection.updateOne(
    { _id: new mongoose.Types.ObjectId(id) },
    { $set: { createdAt: new Date(iso) } },
  );

/** Supertest: collect a binary body into a Buffer. */
const binary = (res, cb) => {
  const chunks = [];
  res.on('data', (c) => chunks.push(c));
  res.on('end', () => cb(null, Buffer.concat(chunks)));
};

beforeAll(async () => {
  admin = await signInAs('admin');
  staff = await signInAs('staff');
  product = await createProduct({
    name: 'Report cable',
    sellingPrice: 1000,
    buyingPrice: 400,
    stock: 100,
  });

  // A: 10 Jan, 2 units with 10% off (net 1800, cost 800).
  // B: 11 Jan, 1 unit (net 1000, cost 400).
  // One unit of A comes back on 11 Jan (net 900 refunded, cost 400 back).
  const sell = async (quantity, discount) =>
    (
      await admin.agent
        .post('/api/v1/sales')
        .send({
          lines: [{ product: String(product._id), quantity, ...(discount ? { discount } : {}) }],
          paymentMethod: 'card',
        })
        .expect(201)
    ).body.data;
  saleA = await sell(2, { type: 'percent', value: 10 });
  saleB = await sell(1);
  const ret = await admin.agent
    .post(`/api/v1/sales/${saleA.id}/returns`)
    .send({
      lines: [{ product: String(product._id), quantity: 1 }],
      reason: 'damaged',
      refundMethod: 'card',
    })
    .expect(201);

  await backdate(Sale, saleA.id, '2026-01-10T10:00:00Z');
  await backdate(Sale, saleB.id, '2026-01-11T20:30:00Z');
  await backdate(Return, ret.body.data.id, '2026-01-11T09:00:00Z');
});

const query = (q) => new URLSearchParams(q).toString();

describe('GET /reports/sales', () => {
  it('gives one row per day with returns on the day they happened', async () => {
    const res = await admin.agent
      .get(`/api/v1/reports/sales?${query({ from: '2026-01-09', to: '2026-01-12', tz: 'UTC' })}`)
      .expect(200);
    const { rows, totals } = res.body.data;
    expect(rows.map((r) => r.period)).toEqual([
      '2026-01-09',
      '2026-01-10',
      '2026-01-11',
      '2026-01-12',
    ]);
    expect(rows[0]).toMatchObject({ sales: 0, netSales: 0, profit: 0, margin: 0 });
    expect(rows[1]).toMatchObject({
      sales: 1,
      items: 2,
      gross: 2000,
      discounts: 200,
      returns: 0,
      netSales: 1800,
      cost: 800,
      profit: 1000,
      margin: 55.6,
    });
    expect(rows[2]).toMatchObject({
      sales: 1,
      items: 0, // 1 sold, 1 returned
      gross: 1000,
      returns: 900,
      returnCount: 1,
      netSales: 100,
      cost: 0,
      profit: 100,
    });
    // The totals equal the sales' own profit after returns: 500 + 600.
    expect(totals).toMatchObject({
      sales: 2,
      netSales: 1900,
      cost: 800,
      profit: 1100,
      margin: 57.9,
    });
  });

  it('puts sales on the day they happened in the reader’s time zone', async () => {
    // B was 20:30 UTC on 11 Jan, which is 01:30 on 12 Jan in Karachi.
    const res = await admin.agent
      .get(
        `/api/v1/reports/sales?${query({ from: '2026-01-11', to: '2026-01-12', tz: 'Asia/Karachi' })}`,
      )
      .expect(200);
    const [day11, day12] = res.body.data.rows;
    expect(day11.sales).toBe(0);
    expect(day12).toMatchObject({ sales: 1, gross: 1000 });
  });

  it('groups by month', async () => {
    const res = await admin.agent
      .get(
        `/api/v1/reports/sales?${query({ from: '2025-12-01', to: '2026-02-28', tz: 'UTC', unit: 'month' })}`,
      )
      .expect(200);
    expect(res.body.data.rows.map((r) => [r.period, r.sales, r.profit])).toEqual([
      ['2025-12', 0, 0],
      ['2026-01', 2, 1100],
      ['2026-02', 0, 0],
    ]);
  });

  it('validates the range and falls back to UTC for unknown zones', async () => {
    await admin.agent
      .get(`/api/v1/reports/sales?${query({ from: '2026-01-10', to: '2026-01-01' })}`)
      .expect(400);
    await admin.agent
      .get(`/api/v1/reports/sales?${query({ from: '2020-01-01', to: '2026-01-01' })}`)
      .expect(400);
    await admin.agent.get('/api/v1/reports/sales?from=yesterday&to=today').expect(400);
    const res = await admin.agent
      .get(
        `/api/v1/reports/sales?${query({ from: '2026-01-10', to: '2026-01-10', tz: 'Mars/Base' })}`,
      )
      .expect(200);
    expect(res.body.data.tz).toBe('UTC');
  });

  it('is for admins only', async () => {
    await staff.agent
      .get(`/api/v1/reports/sales?${query({ from: '2026-01-10', to: '2026-01-11' })}`)
      .expect(403);
    await staff.agent
      .get(`/api/v1/reports/products?${query({ from: '2026-01-10', to: '2026-01-11' })}`)
      .expect(403);
    await staff.agent.get('/api/v1/dashboard').expect(403);
  });
});

describe('GET /reports/products', () => {
  it('shows what each product sold and earned, net of returns', async () => {
    const res = await admin.agent
      .get(`/api/v1/reports/products?${query({ from: '2026-01-10', to: '2026-01-11', tz: 'UTC' })}`)
      .expect(200);
    const row = res.body.data.rows.find((r) => r.product === String(product._id));
    expect(row).toMatchObject({
      name: 'Report cable',
      sold: 3,
      returned: 1,
      quantity: 2,
      netSales: 1900,
      cost: 800,
      profit: 1100,
      margin: 57.9,
      share: 100,
      stock: 98,
    });
    expect(res.body.data.totals).toMatchObject({ netSales: 1900, profit: 1100, products: 1 });
  });
});

describe('Excel exports', () => {
  it('exports the sales report with real numbers, formats, a header and a total', async () => {
    const res = await admin.agent
      .get(
        `/api/v1/reports/sales.xlsx?${query({ from: '2026-01-10', to: '2026-01-11', tz: 'UTC' })}`,
      )
      .buffer(true)
      .parse(binary)
      .expect(200);
    expect(res.headers['content-type']).toBe(
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    expect(res.headers['content-disposition']).toBe(
      'attachment; filename="sales-2026-01-10-to-2026-01-11.xlsx"',
    );

    const book = new ExcelJS.Workbook();
    await book.xlsx.load(res.body);
    const sheet = book.getWorksheet('Sales by day');
    expect(sheet.getRow(1).values.slice(1)).toEqual([
      'Date',
      'Sales',
      'Items',
      'Gross sales',
      'Discounts',
      'Returns',
      'Net sales',
      'Cost',
      'Profit',
      'Margin',
    ]);
    expect(sheet.getRow(1).font.bold).toBe(true);
    expect(sheet.views[0]).toMatchObject({ state: 'frozen', ySplit: 1 });

    const jan10 = sheet.getRow(2);
    expect(jan10.getCell(1).value).toEqual(new Date('2026-01-10T00:00:00Z'));
    expect(jan10.getCell(7).value).toBe(18); // net sales, in dollars
    expect(jan10.getCell(7).numFmt).toBe('"$"#,##0.00;-"$"#,##0.00');
    expect(jan10.getCell(10).value).toBeCloseTo(0.556);
    expect(jan10.getCell(10).numFmt).toBe('0.0%');

    const total = sheet.getRow(4);
    expect(total.getCell(1).value).toBe('Total');
    expect(total.getCell(9).value).toBe(11);
    expect(total.font.bold).toBe(true);
    expect(book.getWorksheet('About')).toBeTruthy();
  });

  it('exports the product report', async () => {
    const res = await admin.agent
      .get(
        `/api/v1/reports/products.xlsx?${query({ from: '2026-01-10', to: '2026-01-11', tz: 'UTC' })}`,
      )
      .buffer(true)
      .parse(binary)
      .expect(200);
    const book = new ExcelJS.Workbook();
    await book.xlsx.load(res.body);
    const sheet = book.getWorksheet('Products');
    expect(sheet.getRow(2).getCell(1).value).toBe('Report cable');
    expect(sheet.getRow(2).getCell(6).value).toBe(2);
    expect(sheet.getRow(3).getCell(1).value).toBe('Total');
  });
});

describe('dashboard', () => {
  it('compares today so far with the same time last week', async () => {
    const extra = await createProduct({ sellingPrice: 2000, buyingPrice: 500, stock: 20 });
    const sell = async () =>
      (
        await admin.agent
          .post('/api/v1/sales')
          .send({
            lines: [{ product: String(extra._id), quantity: 1 }],
            paymentMethod: 'cash',
            amountTendered: 2000,
          })
          .expect(201)
      ).body.data;
    const today = await sell();
    const lastWeekEarly = await sell();
    const lastWeekLate = await sell();
    await backdate(Sale, today.id, '2026-02-18T09:00:00Z');
    await backdate(Sale, lastWeekEarly.id, '2026-02-11T08:00:00Z');
    // After the time of day we're at today, so it doesn't count yet.
    await backdate(Sale, lastWeekLate.id, '2026-02-11T15:00:00Z');

    const data = await dashboard({ tz: 'UTC', now: new Date('2026-02-18T12:00:00Z') });
    expect(data.today).toBe('2026-02-18');
    expect(data.comparedWith).toBe('2026-02-11');
    expect(data.kpis.sales).toEqual({ value: 1, previous: 1 });
    expect(data.kpis.netSales).toEqual({ value: 2000, previous: 2000 });
    expect(data.kpis.profit).toEqual({ value: 1500, previous: 1500 });
    expect(data.kpis.averageSale.value).toBe(2000);
    expect(data.kpis.breakdown).toBeUndefined();

    // What's behind the numbers, for the hover details.
    expect(data.breakdown.today).toMatchObject({
      gross: 2000,
      discounts: 0,
      returns: 0,
      returnCount: 0,
      items: 1,
      cost: 500,
      margin: 75,
    });
    expect(data.breakdown.lastWeek).toMatchObject({ gross: 2000, items: 1 });

    // Hour by hour: today up to now (noon), last week's whole day.
    expect(data.pace.today).toHaveLength(24);
    expect(data.pace.today[9]).toBe(2000);
    expect(data.pace.today[12]).toBe(0);
    expect(data.pace.today[13]).toBeNull();
    expect(data.pace.lastWeek[8]).toBe(2000);
    expect(data.pace.lastWeek[15]).toBe(2000);
    expect(data.pace.lastWeek.every((v) => v !== null)).toBe(true);

    const total30 = data.categories.reduce((sum, c) => sum + c.netSales, 0);
    expect(total30).toBe(data.chart.days.reduce((sum, d) => sum + d.netSales, 0));
    expect(data.categories[0]).toMatchObject({
      name: expect.any(String),
      margin: expect.any(Number),
    });

    expect(data.chart.days).toHaveLength(30);
    expect(data.chart.days.at(-1)).toMatchObject({ period: '2026-02-18', sales: 1 });
    expect(data.chart.months).toHaveLength(12);
    expect(data.chart.months.find((m) => m.period === '2026-01')).toMatchObject({ profit: 1100 });
    expect(data.payments.map((p) => p.method)).toEqual(['cash', 'card', 'bank_transfer']);
    expect(data.topProducts.byQuantity[0]).toMatchObject({ product: String(extra._id) });
  });

  it('answers the dashboard request with everything in one go', async () => {
    const res = await admin.agent.get('/api/v1/dashboard?tz=Europe/London').expect(200);
    expect(Object.keys(res.body.data)).toEqual(
      expect.arrayContaining([
        'kpis',
        'chart',
        'topProducts',
        'payments',
        'lowStock',
        'recentSales',
      ]),
    );
    expect(res.body.data.tz).toBe('Europe/London');
  });
});
