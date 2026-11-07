import mongoose from 'mongoose';
import { ERROR_CODES, SOCKET_EVENTS } from '@tillbook/shared/constants';
import { formatMoney } from '@tillbook/shared/money';
import { computeSale, saleCost } from '@tillbook/shared/sale';
import { withTransaction } from '#src/lib/db.js';
import { broadcast, broadcastStock } from '#src/lib/realtime.js';
import { AppError, badRequest, insufficientStock, notFound } from '#src/lib/errors.js';
import { escapeRegex, paginate } from '#src/lib/pagination.js';
import { nextNumber } from '#src/models/Counter.js';
import { Customer } from '#src/models/Customer.js';
import { Product } from '#src/models/Product.js';
import { Sale } from '#src/models/Sale.js';
import { serializeSale, serializeSaleLine, serializeSaleRow } from '#src/serializers/sale.js';
import { canSeeCost } from '#src/serializers/visibility.js';
import { logActivity } from './activity.service.js';
import { applyMovements } from './ledger.service.js';
import { saleReturns } from './returns.service.js';
import { getSettings } from './settings.service.js';

const priceChanged = (message, details) =>
  new AppError(409, ERROR_CODES.PRICE_CHANGED, message, undefined, details);

/**
 * Check every line against the catalogue and price it from the database. Prices sent by the
 * client are never used.
 */
function priceLines(input, products) {
  const byId = new Map(products.map((p) => [String(p._id), p]));
  return input.lines.map((line, index) => {
    const product = byId.get(line.product);
    const field = `lines.${index}.product`;
    if (!product || product.deletedAt) {
      throw badRequest('A product in the cart is no longer sold. Remove it and try again.', {
        [field]: 'Product not found or deleted',
      });
    }
    if (!product.active) {
      throw badRequest(`“${product.name}” is inactive and can’t be sold.`, {
        [field]: 'Product is inactive',
      });
    }
    return { line, product };
  });
}

/**
 * Create a sale: price the cart, check payment, take the next invoice number, take the stock
 * and write the sale and its activity entry, all in one transaction. If any step fails
 * (not enough stock, a deleted product, a price change) nothing at all is saved, and the
 * invoice number is not used up.
 */
async function createSaleInTransaction(input, actor, audit, session) {
  const settings = await getSettings({ session });
  const money = (minor) => formatMoney(minor, { currency: settings.currency });

  const products = await Product.find({ _id: { $in: input.lines.map((l) => l.product) } })
    .select('name sku sellingPrice buyingPrice active deletedAt')
    .session(session)
    .lean();
  const priced = priceLines(input, products);

  const totals = computeSale({
    lines: priced.map(({ line, product }) => ({
      unitPrice: product.sellingPrice,
      quantity: line.quantity,
      discount: line.discount ?? null,
    })),
    cartDiscount: input.cartDiscount ?? null,
    taxRate: settings.taxRate ?? 0,
  });

  // The cashier quoted a total; if prices moved since, don't charge something different.
  if (input.expectedTotal !== undefined && input.expectedTotal !== totals.total) {
    throw priceChanged(
      `Prices changed since this sale was started. The total is now ${money(totals.total)}, not ${money(input.expectedTotal)}. Check the cart and try again.`,
      {
        expectedTotal: input.expectedTotal,
        total: totals.total,
        prices: priced.map(({ product }) => ({
          productId: String(product._id),
          sellingPrice: product.sellingPrice,
        })),
      },
    );
  }

  let amountTendered = totals.total;
  let change = 0;
  if (input.paymentMethod === 'cash') {
    amountTendered = input.amountTendered;
    if (amountTendered < totals.total) {
      throw badRequest(`The amount received is less than the total (${money(totals.total)}).`, {
        amountTendered: `At least ${money(totals.total)}`,
      });
    }
    change = amountTendered - totals.total;
  }

  let customer = null;
  if (input.customer) {
    customer = await Customer.findOne({ _id: input.customer, deletedAt: null })
      .select('name')
      .session(session)
      .lean();
    if (!customer) {
      throw badRequest('That customer no longer exists. Choose another or sell without one.', {
        customer: 'Customer not found',
      });
    }
  }

  const lines = priced.map(({ line, product }, i) => {
    const t = totals.lines[i];
    return {
      product: product._id,
      name: product.name,
      sku: product.sku,
      quantity: line.quantity,
      unitPrice: product.sellingPrice,
      unitCost: product.buyingPrice,
      discount: line.discount ?? null,
      lineDiscount: t.lineDiscount,
      lineTotal: t.lineTotal,
      cartDiscountShare: t.cartShare,
      taxShare: t.taxShare,
      netTotal: t.net,
    };
  });

  const invoiceNo = await nextNumber('invoice', 'INV', { session });
  const saleId = new mongoose.Types.ObjectId();

  await applyMovements(
    lines.map((line) => ({
      product: line.product,
      quantity: -line.quantity,
      type: 'sale',
      refType: 'Sale',
      refId: saleId,
      refLabel: invoiceNo,
      unitCost: line.unitCost,
      user: actor,
    })),
    { session },
  );

  const [sale] = await Sale.create(
    [
      {
        _id: saleId,
        invoiceNo,
        clientId: input.clientId ?? null,
        lines,
        subtotal: totals.subtotal,
        lineDiscountTotal: totals.lineDiscountTotal,
        cartDiscount: input.cartDiscount ?? null,
        cartDiscountAmount: totals.cartDiscountAmount,
        discountTotal: totals.discountTotal,
        taxRate: settings.taxRate ?? 0,
        taxTotal: totals.taxTotal,
        total: totals.total,
        costTotal: saleCost(lines),
        itemCount: totals.itemCount,
        paymentMethod: input.paymentMethod,
        amountTendered,
        change,
        customer: customer?._id ?? null,
        customerName: customer?.name ?? '',
        cashier: actor.id,
        cashierName: actor.name,
        note: input.note ?? '',
      },
    ],
    { session },
  );

  await logActivity({
    ...audit,
    session,
    action: 'create',
    entity: 'sale',
    entityId: sale._id,
    label: invoiceNo,
    after: {
      invoiceNo,
      items: totals.itemCount,
      total: totals.total,
      discountTotal: totals.discountTotal,
      paymentMethod: input.paymentMethod,
      ...(customer ? { customer: customer.name } : {}),
    },
  });

  return sale;
}

/** Live update for every till and the dashboard (no cost or profit in the payload). */
function announceSale(sale) {
  broadcast(SOCKET_EVENTS.SALE_CREATED, {
    id: String(sale._id),
    invoiceNo: sale.invoiceNo,
    total: sale.total,
    itemCount: sale.itemCount,
    cashierName: sale.cashierName,
    createdAt: sale.createdAt,
  });
  broadcastStock(sale.lines.map((l) => l.product)).catch(() => {});
}

/** Stock errors from the ledger, reworded for the till. */
async function friendlyStockError(err) {
  const { productId, available } = err.details ?? {};
  const product = productId ? await Product.findById(productId).select('name').lean() : null;
  if (!product) return err;
  const message =
    available > 0
      ? `Only ${available} of “${product.name}” left in stock. Lower the quantity and try again.`
      : `“${product.name}” is out of stock. Remove it from the sale to continue.`;
  return insufficientStock(message, err.details);
}

/**
 * Returns { sale, replayed }. `replayed` is true when this clientId was already used: the
 * original sale is returned instead of charging twice (double click, retry after a timeout).
 */
export async function createSale(input, audit) {
  const role = audit.actor.role;
  const actor = { id: audit.actor.id, name: audit.actor.name };

  const findReplay = async () => {
    if (!input.clientId) return null;
    const existing = await Sale.findOne({ clientId: input.clientId })
      .populate('customer', 'name phone')
      .lean();
    return existing ? { sale: serializeSale(existing, role), replayed: true } : null;
  };

  const replay = await findReplay();
  if (replay) return replay;

  try {
    const sale = await withTransaction((session) =>
      createSaleInTransaction(input, actor, audit, session),
    );
    const populated = await Sale.findById(sale._id).populate('customer', 'name phone').lean();
    announceSale(populated);
    return { sale: serializeSale(populated, role), replayed: false };
  } catch (err) {
    // Two identical requests raced: the second hit the unique clientId index.
    if (err?.code === 11000 && err.keyPattern?.clientId) {
      const raced = await findReplay();
      if (raced) return raced;
    }
    if (err?.code === ERROR_CODES.INSUFFICIENT_STOCK) throw await friendlyStockError(err);
    throw err;
  }
}

export async function getSale(id, role) {
  const sale = await Sale.findById(id).populate('customer', 'name phone').lean();
  if (!sale) throw notFound('Sale not found.');
  return { ...serializeSale(sale, role), returns: await saleReturns(sale._id, role) };
}

/** The product's line on each of its last sales, newest first (product drawer). */
export async function productSales(productId, role, limit = 20) {
  if (!(await Product.exists({ _id: productId }))) throw notFound('Product not found.');
  const sales = await Sale.find({ 'lines.product': productId })
    .sort({ createdAt: -1, _id: -1 })
    .limit(limit)
    .select({ invoiceNo: 1, createdAt: 1, cashierName: 1, status: 1, 'lines.$': 1 })
    .lean();
  return sales.map((sale) => {
    const line = serializeSaleLine(sale.lines[0], role);
    return {
      saleId: String(sale._id),
      invoiceNo: sale.invoiceNo,
      createdAt: sale.createdAt,
      cashierName: sale.cashierName,
      status: sale.status,
      ...line,
    };
  });
}

const oid = (value) => new mongoose.Types.ObjectId(value);

export function salesFilter({ from, to, paymentMethod, cashier, status, customer, q }) {
  const filter = {};
  if (from || to) {
    filter.createdAt = {};
    if (from) filter.createdAt.$gte = from;
    if (to) filter.createdAt.$lte = to;
  }
  if (paymentMethod) filter.paymentMethod = paymentMethod;
  if (cashier) filter.cashier = oid(cashier);
  if (status) filter.status = status;
  if (customer) filter.customer = oid(customer);
  if (q) {
    const pattern = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ invoiceNo: pattern }, { customerName: pattern }];
  }
  return filter;
}

/**
 * Sales list plus a summary of everything matching the filters (not just this page):
 * number of sales, takings, refunds, and for admins the profit after returns.
 */
export async function listSales(query, role) {
  const filter = salesFilter(query);
  const admin = canSeeCost(role);
  const page = await paginate(Sale, filter, query, {
    select: '-lines',
    map: (sale) => serializeSaleRow(sale, role),
  });
  const [summary] = await Sale.aggregate([
    { $match: filter },
    {
      $group: {
        _id: null,
        count: { $sum: 1 },
        total: { $sum: '$total' },
        refunded: { $sum: '$refundedTotal' },
        profit: {
          $sum: {
            $subtract: [
              { $subtract: ['$total', { $add: ['$taxTotal', '$refundedNet'] }] },
              { $subtract: ['$costTotal', '$returnedCost'] },
            ],
          },
        },
      },
    },
  ]);
  return {
    ...page,
    summary: {
      count: summary?.count ?? 0,
      total: summary?.total ?? 0,
      refunded: summary?.refunded ?? 0,
      ...(admin ? { profit: summary?.profit ?? 0 } : {}),
    },
  };
}

/** Everyone who has made a sale, for the cashier filter (staff can't list users). */
export async function saleCashiers() {
  const rows = await Sale.aggregate([
    { $group: { _id: '$cashier', name: { $last: '$cashierName' } } },
    { $sort: { name: 1 } },
  ]);
  return rows.map((r) => ({ id: String(r._id), name: r.name }));
}
