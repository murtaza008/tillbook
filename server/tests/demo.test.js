import fs from 'node:fs';
import zlib from 'node:zlib';
import mongoose from 'mongoose';
import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { env } from '#src/config/env.js';
import { startOfDayIn } from '#src/lib/time.js';
import { Counter } from '#src/models/Counter.js';
import { Product } from '#src/models/Product.js';
import { Return } from '#src/models/Return.js';
import { Sale } from '#src/models/Sale.js';
import { StockMovement } from '#src/models/StockMovement.js';
import { User } from '#src/models/User.js';
import { prepareSnapshot, resetDemo } from '#src/services/demo.service.js';
import { reconcileStock } from '#src/services/ledger.service.js';
import { stockSummary } from '#src/services/stock.service.js';
import { app, useTestDb } from './helpers.js';

useTestDb();

// A Thursday afternoon in the shop's time zone.
const NOW = new Date(startOfDayIn('2026-11-12', 'America/Chicago').getTime() + 16 * 3_600_000);
let result;

beforeAll(async () => {
  result = await resetDemo({ now: NOW });
}, 60_000);

describe('demo reset', () => {
  it('loads a full shop whose history ends now', async () => {
    expect(result).toMatchObject({
      products: 115,
      customers: 25,
      categories: 8,
      settings: 1,
      users: 3,
    });
    expect(result.sales).toBeGreaterThan(1500);
    expect(result.shiftDays % 7).toBe(0);

    const last = await Sale.findOne().sort({ createdAt: -1 }).lean();
    const first = await Sale.findOne().sort({ createdAt: 1 }).lean();
    expect(last.createdAt.getTime()).toBeLessThanOrEqual(NOW.getTime());
    // Today already has sales (it's the afternoon), and there are at least 90 days of history.
    expect(last.createdAt.getTime()).toBeGreaterThan(
      startOfDayIn('2026-11-12', 'America/Chicago').getTime(),
    );
    expect((NOW - first.createdAt) / 86_400_000).toBeGreaterThan(90);
  });

  it('keeps the ledger and the cached stock in agreement', async () => {
    const { mismatches } = await reconcileStock();
    expect(mismatches).toEqual([]);
    expect(await StockMovement.countDocuments({ createdAt: { $gt: NOW } })).toBe(0);
  });

  it('numbers invoices without gaps and continues from the last one', async () => {
    const numbers = (await Sale.find().select('invoiceNo').lean())
      .map((s) => Number(s.invoiceNo.slice(4)))
      .sort((a, b) => a - b);
    expect(numbers[0]).toBe(1);
    expect(numbers.at(-1)).toBe(numbers.length);
    expect((await Counter.findById('invoice').lean()).seq).toBe(numbers.length);
  });

  it('matches every sale’s refund totals to its returns', async () => {
    const returns = await Return.find().lean();
    expect(returns.length).toBeGreaterThan(20);
    for (const r of returns.slice(0, 30)) {
      const sale = await Sale.findById(r.sale).lean();
      const all = returns.filter((x) => String(x.sale) === String(sale._id));
      expect(sale.refundedTotal).toBe(all.reduce((s, x) => s + x.totalRefund, 0));
      expect(sale.status).not.toBe('completed');
    }
  });

  it('has busier weekends, some low stock and working demo accounts', async () => {
    const byWeekday = await Sale.aggregate([
      {
        $group: {
          _id: { $dayOfWeek: { date: '$createdAt', timezone: 'America/Chicago' } },
          n: { $sum: 1 },
        },
      },
    ]);
    const count = Object.fromEntries(byWeekday.map((d) => [d._id, d.n]));
    // 7 = Saturday, 3 = Tuesday.
    expect(count[7]).toBeGreaterThan(count[3] * 1.5);

    const summary = await stockSummary();
    // "A few products below their reorder level": the neglected ones, not a third of the shop.
    expect(summary.lowStock).toBeGreaterThanOrEqual(3);
    expect(summary.lowStock).toBeLessThanOrEqual(15);

    const login = await request(app).post('/api/v1/auth/demo').send({ role: 'admin' }).expect(200);
    expect(login.body.user.name).toBe('Amira Khan');
    // The extra staff account exists for the reports but can't be signed into.
    const ravi = await User.findOne({ isDemo: { $ne: true } })
      .select('+passwordHash')
      .lean();
    expect(ravi.name).toBe('Ravi Shankar');
    await request(app)
      .post('/api/v1/auth/login')
      .send({ email: ravi.email, password: env.DEMO_PASSWORD })
      .expect(401);
  });

  it('gives every product a sensible price and margin', async () => {
    const products = await Product.find().lean();
    for (const p of products) {
      expect(p.sellingPrice).toBeGreaterThan(p.buyingPrice);
      expect(p.barcode).toMatch(/^2\d{12}$/);
    }
  });
});

describe('demo snapshot on any day', () => {
  const snapshot = mongoose.mongo.BSON.EJSON.parse(
    zlib.gunzipSync(fs.readFileSync(new URL('../seed/demo-snapshot.json.gz', import.meta.url))),
  );

  it('always keeps the shop settings and demo users, months after it was built', () => {
    for (let days = 0; days <= 400; days += 23) {
      const now = new Date(NOW.getTime() + days * 86_400_000);
      const { collections } = prepareSnapshot(snapshot, now);
      expect(collections.settings, `settings ${days} days later`).toHaveLength(1);
      expect(
        collections.users.filter((u) => u.isDemo),
        `users ${days} days later`,
      ).toHaveLength(2);
      for (const doc of [...collections.settings, ...collections.users]) {
        expect(doc.createdAt.getTime()).toBeLessThanOrEqual(now.getTime());
      }
      expect(collections.sales.length).toBeGreaterThan(1500);
    }
  });
});

describe('POST /demo/reset', () => {
  const KEY = 'a-very-long-secret-reset-key-for-tests'; // set in vitest.config.js

  it('refuses a missing or wrong key', async () => {
    await request(app).post('/api/v1/demo/reset').expect(403);
    await request(app).post('/api/v1/demo/reset').set('X-Demo-Reset-Key', 'nope').expect(403);
    await request(app)
      .post('/api/v1/demo/reset')
      .set('X-Demo-Reset-Key', KEY.toUpperCase())
      .expect(403);
  });

  it('resets with the right key', async () => {
    const res = await request(app)
      .post('/api/v1/demo/reset')
      .set('X-Demo-Reset-Key', KEY)
      .expect(200);
    expect(res.body.data).toMatchObject({ products: 115, customers: 25 });
  }, 60_000);
});

describe('GET /demo/reset (Vercel Cron)', () => {
  const KEY = 'a-very-long-secret-reset-key-for-tests';

  it('needs the key as a bearer token', async () => {
    await request(app).get('/api/v1/demo/reset').expect(403);
    await request(app).get('/api/v1/demo/reset').set('Authorization', 'Bearer nope').expect(403);
    // The POST header is not accepted here.
    await request(app).get('/api/v1/demo/reset').set('X-Demo-Reset-Key', KEY).expect(403);
  });

  it('resets with "Authorization: Bearer <key>"', async () => {
    const res = await request(app)
      .get('/api/v1/demo/reset')
      .set('Authorization', `Bearer ${KEY}`)
      .expect(200);
    expect(res.body.data).toMatchObject({ products: 115, customers: 25 });
  }, 60_000);
});
