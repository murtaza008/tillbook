/**
 * Builds the demo shop's history by calling the same services as the real app (products,
 * stock receipts, sales, returns, adjustments, customers), one event at a time on a
 * simulated clock. Every row the services write is then moved to the simulated time, so
 * the ledger, invoices, returns, activity log and reports are exactly what the app itself
 * would have produced over those weeks.
 *
 * Runs against any connected database; scripts/build-seed.js runs it on an in-memory
 * MongoDB and saves the result as the demo snapshot.
 */
import crypto from 'node:crypto';
import {
  adjustmentSchema,
  customerSchema,
  productSchema,
  productUpdateSchema,
  returnCreateSchema,
  saleCreateSchema,
  stockInSchema,
} from '@tillbook/shared/schemas';
import { computeSale, quickCashAmounts } from '@tillbook/shared/sale';
import { hashPassword } from '#src/lib/password.js';
import { addDays, startOfDayIn } from '#src/lib/time.js';
import { ActivityLog } from '#src/models/ActivityLog.js';
import { Category } from '#src/models/Category.js';
import { Customer } from '#src/models/Customer.js';
import { PriceChange } from '#src/models/PriceChange.js';
import { Product } from '#src/models/Product.js';
import { Return } from '#src/models/Return.js';
import { Sale } from '#src/models/Sale.js';
import { Settings, SETTINGS_ID } from '#src/models/Settings.js';
import { StockIn } from '#src/models/StockIn.js';
import { StockMovement } from '#src/models/StockMovement.js';
import { User } from '#src/models/User.js';
import { ensureDemoUsers } from '#src/services/auth.service.js';
import { createCategory } from '#src/services/categories.service.js';
import { createCustomer } from '#src/services/customers.service.js';
import { createProduct, updateProduct } from '#src/services/products.service.js';
import { createReturn } from '#src/services/returns.service.js';
import { createSale } from '#src/services/sales.service.js';
import { createAdjustment, createStockIn } from '#src/services/stock.service.js';
import { CATEGORIES, CUSTOMERS, EXTRA_STAFF, SHOP, SHOP_TIME_ZONE } from './data.js';

const cents = (dollars) => Math.round(dollars * 100);

/** Small, fast, seeded PRNG so every build produces the same shop. */
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeRandom(seed) {
  const next = mulberry32(seed);
  const int = (min, max) => min + Math.floor(next() * (max - min + 1));
  const pick = (items) => items[Math.floor(next() * items.length)];
  const weighted = (items, weight) => {
    const total = items.reduce((sum, item) => sum + weight(item), 0);
    let roll = next() * total;
    for (const item of items) {
      roll -= weight(item);
      if (roll <= 0) return item;
    }
    return items.at(-1);
  };
  return { next, int, pick, weighted };
}

/** EAN-13 with an in-store (200–299) prefix and a valid check digit. */
export function ean13(n) {
  const body = `2${String(n).padStart(11, '0')}`;
  const sum = [...body].reduce((acc, d, i) => acc + Number(d) * (i % 2 ? 3 : 1), 0);
  return body + ((10 - (sum % 10)) % 10);
}

// Tables whose rows get moved to the simulated time after each event.
const CREATED = [
  Sale,
  Return,
  StockMovement,
  StockIn,
  ActivityLog,
  PriceChange,
  Customer,
  Product,
  Category,
  User,
];
const UPDATED = [Sale, Customer, Product, Category, User];

/**
 * Run `fn` as if it happened at `when`: everything it created (and updated) gets that time.
 * Events run one after another, and simulated times are in the past, so the window
 * [start of call, now] only ever catches this event's rows.
 */
async function at(when, fn) {
  const since = new Date(Date.now() - 1);
  const result = await fn();
  for (const model of CREATED) {
    const set = { createdAt: when, ...(UPDATED.includes(model) ? { updatedAt: when } : {}) };
    await model.collection.updateMany({ createdAt: { $gte: since } }, { $set: set });
  }
  for (const model of UPDATED) {
    await model.collection.updateMany(
      { updatedAt: { $gte: since } },
      { $set: { updatedAt: when } },
    );
  }
  return result;
}

// Busy days: Monday … Sunday (day 0 of the simulation is a Monday).
const SALES_BY_WEEKDAY = [14, 13, 14, 16, 21, 28, 20];
// Relative footfall per opening hour, 10:00 … 20:00.
const HOURLY = [1, 2, 4, 4, 2, 2, 2, 4, 4, 3, 1];

/**
 * startDay must be a Monday. Returns a summary of what was created.
 * log(message) receives progress lines.
 */
export async function generateHistory({
  startDay,
  days,
  tz = SHOP_TIME_ZONE,
  seed = 20260105,
  log = () => {},
}) {
  const random = makeRandom(seed);
  const time = (day, minutes) =>
    new Date(startOfDayIn(addDays(startDay, day), tz).getTime() + minutes * 60_000);

  // ── Day 0: the shop opens ──────────────────────────────────────────────────────────
  const opening = time(0, 8 * 60);
  await at(opening, async () => {
    await Settings.updateOne({ _id: SETTINGS_ID }, { $set: SHOP }, { upsert: true });
    await ensureDemoUsers();
    await User.create({
      ...EXTRA_STAFF,
      active: true,
      passwordHash: await hashPassword(crypto.randomUUID()),
    });
  });
  const admin = await User.findOne({ email: 'admin@demo.tillbook.app' }).lean();
  const staff = await User.findOne({ email: 'staff@demo.tillbook.app' }).lean();
  const ravi = await User.findOne({ email: EXTRA_STAFF.email }).lean();
  const audit = (user) => ({
    actor: { id: String(user._id), name: user.name, role: user.role },
    ip: '',
  });
  const asAdmin = audit(admin);

  const products = [];
  let barcode = 1000;
  for (const [index, category] of CATEGORIES.entries()) {
    const created = await at(time(0, 8 * 60 + index), () =>
      createCategory({ name: category.name }, asAdmin),
    );
    for (const [i, [name, cost, price, popularity, reorderLevel]] of category.products.entries()) {
      barcode += 1;
      const product = await at(time(0, 8 * 60 + 10 + index), () =>
        createProduct(
          productSchema.parse({
            name,
            sku: `${category.sku}-${String(i + 1).padStart(3, '0')}`,
            barcode: ean13(barcode),
            category: created.id,
            brand: category.brand,
            buyingPrice: cents(cost),
            sellingPrice: cents(price),
            reorderLevel,
          }),
          asAdmin,
        ),
      );
      products.push({
        id: product.id,
        name,
        brand: category.brand,
        category: category.name,
        cost: cents(cost),
        price: cents(price),
        popularity,
        reorderLevel,
        stock: 0,
        // Roughly a week and a half of sales, never less than twice the reorder level.
        target: Math.max(reorderLevel * 2, Math.ceil(popularity * 0.45 * 1.6) + reorderLevel),
      });
    }
  }
  log(`${products.length} products`);

  // A handful of products stop being reordered three weeks before the end, so the demo
  // has real low-stock and out-of-stock items.
  const neglected = new Set(
    [
      'Car charger 60W USB-C',
      'Magnetic power bank 10,000 mAh',
      'Clear case, Pixel 9',
      'Tempered glass, Galaxy A35',
      'microSD 256 GB A2',
      'USB-C to HDMI adapter 4K',
      'Lightning wired earphones',
    ].map((name) => products.find((p) => p.name === name)?.id),
  );

  const restock = async (day, minutes, { initial = false } = {}) => {
    const bySupplier = new Map();
    for (const p of products) {
      if (!initial && neglected.has(p.id) && day >= days - 24) continue;
      if (!initial && p.stock > p.reorderLevel * 1.5) continue;
      const quantity = p.target - p.stock;
      if (quantity <= 0) continue;
      if (!bySupplier.has(p.brand)) bySupplier.set(p.brand, []);
      bySupplier.get(p.brand).push(p);
    }
    for (const [brand, list] of bySupplier) {
      // Halfway through, one supplier puts its prices up a little: price history shows it.
      const costUp = !initial && brand === 'Voltra' && day >= Math.floor(days / 2);
      await at(time(day, minutes), () =>
        createStockIn(
          stockInSchema.parse({
            supplier: `${brand} Distribution`,
            reference: `PO-${String(day).padStart(3, '0')}-${brand.slice(0, 3).toUpperCase()}`,
            updateBuyingPrice: true,
            lines: list.map((p) => ({
              product: p.id,
              quantity: p.target - p.stock,
              unitCost: costUp ? Math.round(p.cost * 1.06) : p.cost,
            })),
          }),
          asAdmin,
        ),
      );
      for (const p of list) {
        p.stock = p.target;
        if (costUp) p.cost = Math.round(p.cost * 1.06);
      }
    }
  };
  await restock(0, 8 * 60 + 30, { initial: true });

  // ── Customers arrive over the first weeks ───────────────────────────────────────────
  const customers = [];
  const customerDay = (k) => Math.min(days - 1, Math.floor(k * 1.6));

  // ── Every day ───────────────────────────────────────────────────────────────────────
  const scheduledReturns = [];
  let salesMade = 0;
  let returnsMade = 0;
  let skipped = 0;

  for (let day = 0; day < days; day += 1) {
    if (day > 0 && day % 7 === 0) await restock(day, 8 * 60 + 30);

    for (const [k, [name, phone, email, notes]] of CUSTOMERS.entries()) {
      if (customerDay(k) !== day) continue;
      const created = await at(time(day, 9 * 60 + k), () =>
        createCustomer(customerSchema.parse({ name, phone, email, notes }), audit(staff)),
      );
      customers.push({ ...created, regular: k < 6 });
    }

    // A couple of price changes and stock corrections, as a real shop would have.
    if (day === Math.floor(days * 0.4)) {
      for (const name of [
        '20W USB-C fast charger',
        'Wireless earbuds',
        'Tempered glass, iPhone 15',
      ]) {
        const p = products.find((x) => x.name === name);
        p.price += 100;
        await at(time(day, 8 * 60 + 45), () =>
          updateProduct(p.id, productUpdateSchema.parse({ sellingPrice: p.price }), asAdmin),
        );
      }
    }
    if ([11, 32, 50, 69, 87].includes(day)) {
      const p = random.weighted(
        products.filter((x) => x.stock > 2),
        (x) => x.popularity,
      );
      const kind = random.pick(['damaged', 'lost', 'count_correction']);
      const body =
        kind === 'count_correction'
          ? {
              product: p.id,
              reason: kind,
              countedQuantity: p.stock - 1,
              note: 'Weekly shelf count',
            }
          : {
              product: p.id,
              reason: kind,
              quantity: 1,
              note: kind === 'damaged' ? 'Dropped in the store' : '',
            };
      await at(time(day, 19 * 60 + 50), () =>
        createAdjustment(adjustmentSchema.parse(body), asAdmin),
      );
      p.stock -= 1;
    }

    // Today's footfall: weekday pattern, a slow upward trend and some noise.
    const weekday = day % 7;
    const trend = 0.88 + (0.24 * day) / days;
    const count = Math.max(
      4,
      Math.round(SALES_BY_WEEKDAY[weekday] * trend * (0.75 + random.next() * 0.5)),
    );
    const times = Array.from({ length: count }, () => {
      const hour = random.weighted(
        HOURLY.map((w, i) => ({ w, i })),
        (h) => h.w,
      ).i;
      return (10 + hour) * 60 + random.int(0, 59);
    });
    const events = [
      ...times.map((minutes) => ({ minutes, kind: 'sale' })),
      ...scheduledReturns.filter((r) => r.day === day).map((r) => ({ ...r, kind: 'return' })),
    ].sort((a, b) => a.minutes - b.minutes);

    for (const event of events) {
      const when = time(day, event.minutes);

      if (event.kind === 'return') {
        const line = random.pick(event.sale.lines);
        const quantity = line.quantity > 1 && random.next() < 0.3 ? line.quantity : 1;
        const reason = random.weighted(
          [
            { r: 'damaged', w: 4 },
            { r: 'wrong_item', w: 3 },
            { r: 'not_needed', w: 3 },
            { r: 'other', w: 1 },
          ],
          (x) => x.w,
        ).r;
        try {
          await at(when, () =>
            createReturn(
              event.sale.id,
              returnCreateSchema.parse({
                lines: [{ product: line.product, quantity }],
                reason,
                note: reason === 'other' ? 'Gift receipt return' : undefined,
                refundMethod: event.sale.paymentMethod,
              }),
              audit(random.next() < 0.7 ? staff : admin),
            ),
          );
          products.find((p) => p.id === line.product).stock += quantity;
          returnsMade += 1;
        } catch {
          skipped += 1;
        }
        continue;
      }

      // A sale: 1–4 different products, mostly one of each.
      const lineCount = random.weighted(
        [
          { n: 1, w: 55 },
          { n: 2, w: 30 },
          { n: 3, w: 11 },
          { n: 4, w: 4 },
        ],
        (x) => x.w,
      ).n;
      const chosen = new Map();
      for (let i = 0; i < lineCount; i += 1) {
        const inStock = products.filter(
          (p) => p.stock - (chosen.get(p.id) ?? 0) > 0 && !chosen.has(p.id),
        );
        if (inStock.length === 0) break;
        const p = random.weighted(inStock, (x) => x.popularity);
        const wanted = random.weighted(
          [
            { q: 1, w: 85 },
            { q: 2, w: 12 },
            { q: 3, w: 3 },
          ],
          (x) => x.w,
        ).q;
        chosen.set(p.id, Math.min(wanted, p.stock));
      }
      if (chosen.size === 0) continue;

      const lines = [...chosen].map(([product, quantity]) => {
        const discount =
          random.next() < 0.04
            ? random.next() < 0.5
              ? { type: 'percent', value: random.pick([10, 15]) }
              : { type: 'amount', value: random.pick([100, 200, 300]) }
            : null;
        return { product, quantity, discount };
      });
      const cartDiscount =
        random.next() < 0.05 ? { type: 'percent', value: random.pick([5, 10]) } : null;
      const customer =
        customers.length && random.next() < 0.3
          ? random.weighted(customers, (c) => (c.regular ? 6 : 1))
          : null;
      const paymentMethod = random.weighted(
        [
          { m: 'cash', w: 40 },
          { m: 'card', w: 50 },
          { m: 'bank_transfer', w: customer ? 10 : 3 },
        ],
        (x) => x.w,
      ).m;
      const cashier = random.weighted(
        [
          { u: staff, w: 55 },
          { u: ravi, w: 30 },
          { u: admin, w: 15 },
        ],
        (x) => x.w,
      ).u;

      // Cash needs the amount handed over: price the cart the way the server will.
      let amountTendered = null;
      if (paymentMethod === 'cash') {
        const priced = computeSale({
          lines: lines.map((l) => ({
            unitPrice: products.find((p) => p.id === l.product).price,
            quantity: l.quantity,
            discount: l.discount,
          })),
          cartDiscount,
        });
        const options = quickCashAmounts(priced.total);
        amountTendered =
          random.next() < 0.3 ? priced.total : (options[random.int(1, 2)] ?? priced.total);
      }

      try {
        const { sale } = await at(when, () =>
          createSale(
            saleCreateSchema.parse({
              lines,
              cartDiscount,
              paymentMethod,
              amountTendered,
              customer: customer?.id ?? null,
            }),
            audit(cashier),
          ),
        );
        for (const l of lines) products.find((p) => p.id === l.product).stock -= l.quantity;
        salesMade += 1;
        // About 1 in 40 sales comes back within a week.
        if (random.next() < 0.025 && day + 1 < days) {
          scheduledReturns.push({
            day: Math.min(days - 1, day + random.int(1, 6)),
            minutes: random.int(10 * 60, 19 * 60),
            sale: {
              id: sale.id,
              paymentMethod: sale.paymentMethod,
              lines: sale.lines.map((l) => ({ product: l.product, quantity: l.quantity })),
            },
          });
        }
      } catch {
        skipped += 1;
      }
    }
    if (day % 14 === 13) log(`day ${day + 1}/${days}: ${salesMade} sales, ${returnsMade} returns`);
  }

  return {
    products: products.length,
    customers: customers.length,
    sales: salesMade,
    returns: returnsMade,
    skipped,
  };
}
