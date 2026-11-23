import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
import mongoose from 'mongoose';
import { SOCKET_EVENTS } from '@tillbook/shared/constants';
import { saleStatusFor } from '@tillbook/shared/sale';
import { env } from '#src/config/env.js';
import { hashPassword } from '#src/lib/password.js';
import { broadcast, broadcastCatalogChanged } from '#src/lib/realtime.js';
import { ActivityLog } from '#src/models/ActivityLog.js';
import { Category } from '#src/models/Category.js';
import { Counter } from '#src/models/Counter.js';
import { Customer } from '#src/models/Customer.js';
import { Import } from '#src/models/Import.js';
import { LiveEvent } from '#src/models/LiveEvent.js';
import { PriceChange } from '#src/models/PriceChange.js';
import { Product } from '#src/models/Product.js';
import { Return } from '#src/models/Return.js';
import { Sale } from '#src/models/Sale.js';
import { Session } from '#src/models/Session.js';
import { Settings } from '#src/models/Settings.js';
import { StockIn } from '#src/models/StockIn.js';
import { StockMovement } from '#src/models/StockMovement.js';
import { User } from '#src/models/User.js';

/** What the snapshot holds, by name. */
export const SNAPSHOT_COLLECTIONS = {
  users: User,
  settings: Settings,
  categories: Category,
  products: Product,
  pricechanges: PriceChange,
  stockins: StockIn,
  stockmovements: StockMovement,
  customers: Customer,
  sales: Sale,
  returns: Return,
  activitylogs: ActivityLog,
};

const SNAPSHOT_FILE = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../seed/demo-snapshot.json.gz',
);
const DAY = 86_400_000;
// Each loaded history covers between this many and this + 6 days of the snapshot.
const MIN_DAYS = 97;
const DATE_FIELDS = ['createdAt', 'updatedAt', 'deletedAt', 'lastLoginAt'];
// Setup, not history: kept even if their dates land after "now" once moved.
const ALWAYS_KEEP = new Set(['users', 'settings']);

let cached = null;
function readSnapshot() {
  cached ??= mongoose.mongo.BSON.EJSON.parse(
    zlib.gunzipSync(fs.readFileSync(SNAPSHOT_FILE)).toString('utf8'),
  );
  return cached;
}

/**
 * How far to move the snapshot so its history ends today. Moves by whole weeks, so
 * Saturdays stay Saturdays (the busy days), and picks the week in which "now" falls on the
 * last stretch of the snapshot.
 */
export function shiftFor(snapshot, now) {
  const elapsed = Math.floor((now.getTime() - snapshot.startInstant.getTime()) / DAY);
  const offset = ((((elapsed - MIN_DAYS) % 7) + 7) % 7) + MIN_DAYS;
  return (elapsed - offset) * DAY;
}

function shifted(doc, by) {
  const out = { ...doc };
  for (const field of DATE_FIELDS) {
    if (out[field] instanceof Date) out[field] = new Date(out[field].getTime() + by);
  }
  return out;
}

const seqOf = (number) => Number(String(number).split('-').pop()) || 0;

/**
 * Turn the snapshot into a history that ends now: move every date, drop what would be in
 * the future, then recompute what depends on the dropped rows (stock levels from the
 * ledger, returns on each sale, latest prices, document counters).
 */
export function prepareSnapshot(snapshot, now = new Date()) {
  const by = shiftFor(snapshot, now);
  const keep = (doc) => !(doc.createdAt instanceof Date) || doc.createdAt <= now;
  // The shop itself always exists, whatever its dates say: never drop these, just make
  // sure none of their dates is later than now.
  const notLaterThanNow = (doc) => {
    const out = { ...doc };
    for (const field of DATE_FIELDS) {
      if (out[field] instanceof Date && out[field] > now) out[field] = new Date(now);
    }
    return out;
  };
  const c = Object.fromEntries(
    Object.entries(snapshot.collections).map(([name, docs]) => {
      const moved = docs.map((d) => shifted(d, by));
      return [name, ALWAYS_KEEP.has(name) ? moved.map(notLaterThanNow) : moved.filter(keep)];
    }),
  );

  // Stock is the sum of the kept ledger; prices are the last kept price change.
  const stock = new Map();
  for (const m of c.stockmovements) {
    stock.set(String(m.product), (stock.get(String(m.product)) ?? 0) + m.quantity);
  }
  const lastPrice = new Map();
  for (const pc of [...c.pricechanges].sort((a, b) => a.createdAt - b.createdAt)) {
    lastPrice.set(String(pc.product), pc);
  }
  c.products = c.products.map((p) => {
    const price = lastPrice.get(String(p._id));
    return {
      ...p,
      stock: stock.get(String(p._id)) ?? 0,
      ...(price ? { buyingPrice: price.buyingPrice, sellingPrice: price.sellingPrice } : {}),
    };
  });

  // Each sale's returned quantities and refund totals, from the returns that were kept.
  const bySale = new Map();
  for (const r of c.returns) {
    const key = String(r.sale);
    if (!bySale.has(key)) bySale.set(key, []);
    bySale.get(key).push(r);
  }
  c.sales = c.sales.map((sale) => {
    const returns = bySale.get(String(sale._id)) ?? [];
    const returned = new Map();
    for (const r of returns) {
      for (const l of r.lines) {
        returned.set(String(l.product), (returned.get(String(l.product)) ?? 0) + l.quantity);
      }
    }
    const lines = sale.lines.map((l) => ({
      ...l,
      returnedQuantity: returned.get(String(l.product)) ?? 0,
    }));
    return {
      ...sale,
      lines,
      status: saleStatusFor(lines),
      refundedTotal: returns.reduce((s, r) => s + r.totalRefund, 0),
      refundedNet: returns.reduce((s, r) => s + r.refundedNet, 0),
      returnedCost: returns.reduce((s, r) => s + r.costTotal, 0),
    };
  });

  const counters = [
    { _id: 'invoice', seq: Math.max(0, ...c.sales.map((s) => seqOf(s.invoiceNo))) },
    { _id: 'return', seq: Math.max(0, ...c.returns.map((r) => seqOf(r.number))) },
    { _id: 'stock_in', seq: Math.max(0, ...c.stockins.map((s) => seqOf(s.number))) },
  ];
  return { collections: c, counters, shiftDays: by / DAY };
}

/**
 * Replace everything with a fresh copy of the demo shop whose history ends now.
 * Everyone is signed out. Returns counts of what was loaded.
 */
export async function resetDemo({ now = new Date() } = {}) {
  const started = Date.now();
  const { collections, counters, shiftDays } = prepareSnapshot(readSnapshot(), now);

  const demoHash = await hashPassword(env.DEMO_PASSWORD);
  const lockedHash = await hashPassword(crypto.randomUUID());
  collections.users = collections.users.map((u) => ({
    ...u,
    // Demo accounts use the demo password; any other account is locked.
    passwordHash: u.isDemo ? demoHash : lockedHash,
  }));

  const wipe = [...Object.values(SNAPSHOT_COLLECTIONS), Counter, Session, Import, LiveEvent];
  for (const model of wipe) await model.collection.deleteMany({});
  for (const [name, model] of Object.entries(SNAPSHOT_COLLECTIONS)) {
    const docs = collections[name];
    for (let i = 0; i < docs.length; i += 1000) {
      await model.collection.insertMany(docs.slice(i, i + 1000), { ordered: false });
    }
  }
  await Counter.collection.insertMany(counters);

  // Anyone with the app open reloads products, settings and dashboards.
  broadcastCatalogChanged();
  broadcast(SOCKET_EVENTS.SETTINGS_UPDATED, { at: now.toISOString() });

  return {
    ...Object.fromEntries(Object.entries(collections).map(([name, docs]) => [name, docs.length])),
    shiftDays,
    ms: Date.now() - started,
  };
}
