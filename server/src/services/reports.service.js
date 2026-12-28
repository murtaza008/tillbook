import {
  addDays,
  addMonths,
  dayIn,
  daysBetween,
  endOfDayIn,
  monthsBetween,
  startOfDayIn,
} from '#src/lib/time.js';
import { Product } from '#src/models/Product.js';
import { Return } from '#src/models/Return.js';
import { Sale } from '#src/models/Sale.js';
import { serializeSaleRow } from '#src/serializers/sale.js';
import { lowStock, stockSummary } from './stock.service.js';

/**
 * Definitions used by every report, the dashboard and the exports, so the numbers always
 * agree with each other:
 *   gross      list price × quantity (sale subtotals)
 *   discounts  line + sale discounts
 *   returns    revenue given back by returns, without tax, on the day of the return
 *   net sales  gross − discounts − returns (tax is never revenue)
 *   cost       cost of goods sold − cost of goods returned (from the snapshots)
 *   profit     net sales − cost
 *   margin     profit ÷ net sales, as a percentage
 */

const FORMAT = { day: '%Y-%m-%d', month: '%Y-%m' };

const margin = (profit, netSales) => (netSales ? Math.round((profit / netSales) * 1000) / 10 : 0);

async function saleBuckets(start, end, tz, unit) {
  const rows = await Sale.aggregate([
    { $match: { createdAt: { $gte: start, $lte: end } } },
    {
      $group: {
        _id: { $dateToString: { format: FORMAT[unit], date: '$createdAt', timezone: tz } },
        sales: { $sum: 1 },
        items: { $sum: '$itemCount' },
        gross: { $sum: '$subtotal' },
        discounts: { $sum: '$discountTotal' },
        tax: { $sum: '$taxTotal' },
        total: { $sum: '$total' },
        cost: { $sum: '$costTotal' },
      },
    },
  ]);
  return new Map(rows.map((r) => [r._id, r]));
}

async function returnBuckets(start, end, tz, unit) {
  const rows = await Return.aggregate([
    { $match: { createdAt: { $gte: start, $lte: end } } },
    {
      $group: {
        _id: { $dateToString: { format: FORMAT[unit], date: '$createdAt', timezone: tz } },
        returns: { $sum: 1 },
        returnedItems: { $sum: '$itemCount' },
        refunded: { $sum: '$totalRefund' },
        refundedNet: { $sum: '$refundedNet' },
        returnedCost: { $sum: '$costTotal' },
      },
    },
  ]);
  return new Map(rows.map((r) => [r._id, r]));
}

function toRow(period, s = {}, r = {}) {
  const gross = s.gross ?? 0;
  const discounts = s.discounts ?? 0;
  const returns = r.refundedNet ?? 0;
  const netSales = gross - discounts - returns;
  const cost = (s.cost ?? 0) - (r.returnedCost ?? 0);
  const profit = netSales - cost;
  return {
    period,
    sales: s.sales ?? 0,
    items: (s.items ?? 0) - (r.returnedItems ?? 0),
    gross,
    discounts,
    returns,
    returnCount: r.returns ?? 0,
    refunded: r.refunded ?? 0,
    takings: s.total ?? 0,
    netSales,
    cost,
    profit,
    margin: margin(profit, netSales),
  };
}

function sumRows(rows) {
  const t = rows.reduce(
    (acc, row) => {
      for (const key of [
        'sales',
        'items',
        'gross',
        'discounts',
        'returns',
        'returnCount',
        'refunded',
        'takings',
        'netSales',
        'cost',
        'profit',
      ]) {
        acc[key] += row[key];
      }
      return acc;
    },
    {
      sales: 0,
      items: 0,
      gross: 0,
      discounts: 0,
      returns: 0,
      returnCount: 0,
      refunded: 0,
      takings: 0,
      netSales: 0,
      cost: 0,
      profit: 0,
    },
  );
  return { ...t, margin: margin(t.profit, t.netSales) };
}

/** Sales report: one row per day (or month) from `from` to `to`, every period present. */
export async function salesReport({ from, to, tz, unit = 'day' }) {
  const start = startOfDayIn(from, tz);
  const end = endOfDayIn(to, tz);
  const [sales, returns] = await Promise.all([
    saleBuckets(start, end, tz, unit),
    returnBuckets(start, end, tz, unit),
  ]);
  const periods = unit === 'month' ? monthsBetween(from, to) : daysBetween(from, to);
  const rows = periods.map((p) => toRow(p, sales.get(p), returns.get(p)));
  return { from, to, tz, unit, rows, totals: sumRows(rows) };
}

/**
 * Product performance over a period: what each product sold and earned, net of the returns
 * made in the same period.
 */
export async function productReport({ from, to, tz, sort = '-netSales' }) {
  const start = startOfDayIn(from, tz);
  const end = endOfDayIn(to, tz);

  const soldQuery = Sale.aggregate([
    { $match: { createdAt: { $gte: start, $lte: end } } },
    { $unwind: '$lines' },
    {
      $group: {
        _id: '$lines.product',
        name: { $last: '$lines.name' },
        sku: { $last: '$lines.sku' },
        quantity: { $sum: '$lines.quantity' },
        revenue: { $sum: '$lines.netTotal' },
        cost: { $sum: { $multiply: ['$lines.unitCost', '$lines.quantity'] } },
      },
    },
  ]);
  const returnedQuery = Return.aggregate([
    { $match: { createdAt: { $gte: start, $lte: end } } },
    { $unwind: '$lines' },
    {
      $group: {
        _id: '$lines.product',
        name: { $last: '$lines.name' },
        sku: { $last: '$lines.sku' },
        quantity: { $sum: '$lines.quantity' },
        refundedNet: { $sum: '$lines.netAmount' },
        cost: { $sum: { $multiply: ['$lines.unitCost', '$lines.quantity'] } },
      },
    },
  ]);

  const [sold, returned] = await Promise.all([soldQuery, returnedQuery]);

  const byId = new Map();
  for (const s of sold) {
    byId.set(String(s._id), { ...s, returnedQuantity: 0, refundedNet: 0, returnedCost: 0 });
  }
  for (const r of returned) {
    const row = byId.get(String(r._id)) ?? {
      _id: r._id,
      name: r.name,
      sku: r.sku,
      quantity: 0,
      revenue: 0,
      cost: 0,
    };
    byId.set(String(r._id), {
      ...row,
      returnedQuantity: r.quantity,
      refundedNet: r.refundedNet,
      returnedCost: r.cost,
    });
  }

  const products = await Product.find({ _id: { $in: [...byId.values()].map((r) => r._id) } })
    .select('category stock deletedAt')
    .populate('category', 'name')
    .lean();
  const info = new Map(products.map((p) => [String(p._id), p]));

  let rows = [...byId.values()].map((r) => {
    const netSales = r.revenue - r.refundedNet;
    const cost = r.cost - r.returnedCost;
    const profit = netSales - cost;
    const p = info.get(String(r._id));
    return {
      product: String(r._id),
      name: r.name,
      sku: r.sku,
      category: p?.category?.name ?? '',
      stock: p?.stock ?? null,
      deleted: Boolean(p?.deletedAt),
      sold: r.quantity,
      returned: r.returnedQuantity,
      quantity: r.quantity - r.returnedQuantity,
      netSales,
      cost,
      profit,
      margin: margin(profit, netSales),
    };
  });

  const totalNet = rows.reduce((sum, r) => sum + r.netSales, 0);
  rows = rows.map((r) => ({
    ...r,
    share: totalNet ? Math.round((r.netSales / totalNet) * 1000) / 10 : 0,
  }));

  const desc = sort.startsWith('-');
  const key = sort.replace(/^-/, '');
  rows.sort((a, b) => {
    const cmp = key === 'name' ? a.name.localeCompare(b.name) : a[key] - b[key];
    return (desc ? -cmp : cmp) || a.name.localeCompare(b.name);
  });

  const totals = rows.reduce(
    (t, r) => ({
      sold: t.sold + r.sold,
      returned: t.returned + r.returned,
      quantity: t.quantity + r.quantity,
      netSales: t.netSales + r.netSales,
      cost: t.cost + r.cost,
      profit: t.profit + r.profit,
    }),
    { sold: 0, returned: 0, quantity: 0, netSales: 0, cost: 0, profit: 0 },
  );
  return {
    from,
    to,
    tz,
    rows,
    totals: { ...totals, margin: margin(totals.profit, totals.netSales), products: rows.length },
  };
}

/** Takings, profit and count between two instants (returns in the same window count). */
async function periodTotals(start, end) {
  const [[s], [r]] = await Promise.all([
    Sale.aggregate([
      { $match: { createdAt: { $gte: start, $lte: end } } },
      {
        $group: {
          _id: null,
          sales: { $sum: 1 },
          items: { $sum: '$itemCount' },
          gross: { $sum: '$subtotal' },
          discounts: { $sum: '$discountTotal' },
          revenue: { $sum: { $subtract: ['$subtotal', '$discountTotal'] } },
          total: { $sum: '$total' },
          cost: { $sum: '$costTotal' },
        },
      },
    ]),
    Return.aggregate([
      { $match: { createdAt: { $gte: start, $lte: end } } },
      {
        $group: {
          _id: null,
          returns: { $sum: 1 },
          returnedItems: { $sum: '$itemCount' },
          refundedNet: { $sum: '$refundedNet' },
          returnedCost: { $sum: '$costTotal' },
        },
      },
    ]),
  ]);
  const netSales = (s?.revenue ?? 0) - (r?.refundedNet ?? 0);
  const profit = netSales - ((s?.cost ?? 0) - (r?.returnedCost ?? 0));
  const sales = s?.sales ?? 0;
  const cost = (s?.cost ?? 0) - (r?.returnedCost ?? 0);
  return {
    netSales,
    profit,
    sales,
    averageSale: sales ? Math.round((s?.total ?? 0) / sales) : 0,
    // The pieces behind those numbers, for the dashboard's hover details.
    breakdown: {
      gross: s?.gross ?? 0,
      discounts: s?.discounts ?? 0,
      returns: r?.refundedNet ?? 0,
      returnCount: r?.returns ?? 0,
      items: (s?.items ?? 0) - (r?.returnedItems ?? 0),
      takings: s?.total ?? 0,
      cost,
      margin: margin(profit, netSales),
    },
  };
}

/**
 * Net sales in each hour of a day (24 values, the shop's time zone), returns taken off in
 * the hour they happen. Hours after 'until' are null (they haven't happened yet).
 */
async function hourlyNet(start, until, tz) {
  const end = new Date(start.getTime() + 24 * 3_600_000);
  const hour = { $hour: { date: '$createdAt', timezone: tz } };
  const [sales, returns] = await Promise.all([
    Sale.aggregate([
      { $match: { createdAt: { $gte: start, $lt: end } } },
      { $group: { _id: hour, net: { $sum: { $subtract: ['$subtotal', '$discountTotal'] } } } },
    ]),
    Return.aggregate([
      { $match: { createdAt: { $gte: start, $lt: end } } },
      { $group: { _id: hour, net: { $sum: '$refundedNet' } } },
    ]),
  ]);
  const net = Array(24).fill(0);
  for (const row of sales) net[row._id] += row.net;
  for (const row of returns) net[row._id] -= row.net;
  const lastHour = until ? Math.floor((until - start) / 3_600_000) : 23;
  return net.map((value, h) => (h > lastHour ? null : value));
}

/**
 * Everything on the admin dashboard in one request. Today is compared with the same
 * weekday last week up to the same time of day, so a morning isn't compared with a whole day.
 */
export async function dashboard({ tz, now = new Date() }) {
  const today = dayIn(now, tz);
  const todayStart = startOfDayIn(today, tz);
  const lastWeekStart = startOfDayIn(addDays(today, -7), tz);
  const elapsed = now.getTime() - todayStart.getTime();

  const from30 = addDays(today, -29);

  // Independent queries, run side by side: one after another, each would add a full round
  // trip to the database.
  const [
    current,
    previous,
    daily,
    monthly,
    products,
    payments,
    recent,
    paceToday,
    paceLastWeek,
    stock,
    lowStockProducts,
  ] = await Promise.all([
    periodTotals(todayStart, now),
    periodTotals(lastWeekStart, new Date(lastWeekStart.getTime() + elapsed)),
    salesReport({ from: from30, to: today, tz, unit: 'day' }),
    salesReport({
      from: `${addMonths(today.slice(0, 7), -11)}-01`,
      to: today,
      tz,
      unit: 'month',
    }),
    productReport({ from: from30, to: today, tz }),
    Sale.aggregate([
      { $match: { createdAt: { $gte: startOfDayIn(from30, tz), $lte: now } } },
      { $group: { _id: '$paymentMethod', sales: { $sum: 1 }, total: { $sum: '$total' } } },
    ]),
    Sale.find().select('-lines').sort({ createdAt: -1 }).limit(8).lean(),
    hourlyNet(todayStart, now, tz),
    hourlyNet(lastWeekStart, null, tz),
    stockSummary(),
    lowStock({ limit: 6 }, 'admin'),
  ]);

  const { breakdown: todayBreakdown, ...currentKpis } = current;
  const { breakdown: lastWeekBreakdown } = previous;
  const kpis = Object.fromEntries(
    Object.keys(currentKpis).map((key) => [key, { value: current[key], previous: previous[key] }]),
  );

  const topBy = (key) =>
    [...products.rows]
      .filter((p) => p[key] > 0)
      .sort((a, b) => b[key] - a[key] || a.name.localeCompare(b.name))
      .slice(0, 10)
      .map(({ product, name, sku, quantity, netSales, profit }) => ({
        product,
        name,
        sku,
        quantity,
        netSales,
        profit,
      }));

  // Net sales by category over the 30 days, largest first.
  const byCategory = new Map();
  for (const row of products.rows) {
    const name = row.category || 'Uncategorised';
    const c = byCategory.get(name) ?? { name, netSales: 0, profit: 0, quantity: 0, products: 0 };
    c.netSales += row.netSales;
    c.profit += row.profit;
    c.quantity += row.quantity;
    c.products += 1;
    byCategory.set(name, c);
  }
  const categories = [...byCategory.values()]
    .map((c) => ({ ...c, margin: margin(c.profit, c.netSales) }))
    .sort((a, b) => b.netSales - a.netSales);

  const series = (report) =>
    report.rows.map(({ period, netSales, profit, sales }) => ({ period, netSales, profit, sales }));

  return {
    today,
    tz,
    kpis,
    breakdown: { today: todayBreakdown, lastWeek: lastWeekBreakdown },
    // Today's pace against the whole of the same weekday last week, hour by hour.
    pace: {
      today: paceToday,
      lastWeek: paceLastWeek,
    },
    categories,
    comparedWith: addDays(today, -7),
    chart: { days: series(daily), months: series(monthly) },
    topProducts: { byQuantity: topBy('quantity'), byProfit: topBy('profit') },
    payments: ['cash', 'card', 'bank_transfer'].map((method) => {
      const row = payments.find((p) => p._id === method);
      return { method, sales: row?.sales ?? 0, total: row?.total ?? 0 };
    }),
    lowStock: { ...stock, products: lowStockProducts },
    recentSales: recent.map((sale) => serializeSaleRow(sale, 'admin')),
  };
}
