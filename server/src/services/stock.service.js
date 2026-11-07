import mongoose from 'mongoose';
import { countDelta } from '@tillbook/shared/ledger';
import { ADJUSTMENT_REASONS } from '@tillbook/shared/constants';
import { withTransaction } from '#src/lib/db.js';
import { broadcastStock } from '#src/lib/realtime.js';
import { badRequest, notFound } from '#src/lib/errors.js';
import { paginate, searchFilter } from '#src/lib/pagination.js';
import { nextNumber } from '#src/models/Counter.js';
import { PriceChange } from '#src/models/PriceChange.js';
import { Product } from '#src/models/Product.js';
import { StockIn } from '#src/models/StockIn.js';
import { StockMovement } from '#src/models/StockMovement.js';
import { serializeProduct } from '#src/serializers/product.js';
import { serializeMovement, serializeStockIn } from '#src/serializers/stock.js';
import { logActivity } from './activity.service.js';
import { applyMovements } from './ledger.service.js';

const oid = (value) => new mongoose.Types.ObjectId(value);

/** Receive goods: one receipt, one stock movement per line, all or nothing. */
export async function createStockIn(input, audit) {
  const ids = input.lines.map((line) => line.product);
  const products = await Product.find({ _id: { $in: ids }, deletedAt: null })
    .select('name sku buyingPrice sellingPrice')
    .lean();
  const byId = new Map(products.map((p) => [String(p._id), p]));
  input.lines.forEach((line, index) => {
    if (!byId.has(line.product)) {
      throw badRequest('One of the products no longer exists.', {
        [`lines.${index}.product`]: 'Product not found or deleted',
      });
    }
  });

  const lines = input.lines.map((line) => {
    const product = byId.get(line.product);
    return {
      product: product._id,
      name: product.name,
      sku: product.sku,
      quantity: line.quantity,
      unitCost: line.unitCost,
      lineTotal: line.quantity * line.unitCost,
    };
  });
  const actor = { id: audit.actor.id, name: audit.actor.name };

  const receipt = await withTransaction(async (session) => {
    const number = await nextNumber('stock_in', 'SI', { session });
    const [doc] = await StockIn.create(
      [
        {
          number,
          supplier: input.supplier,
          reference: input.reference,
          note: input.note,
          lines,
          totalQuantity: lines.reduce((sum, l) => sum + l.quantity, 0),
          totalCost: lines.reduce((sum, l) => sum + l.lineTotal, 0),
          user: actor.id,
          userName: actor.name,
        },
      ],
      { session },
    );

    await applyMovements(
      lines.map((line) => ({
        product: line.product,
        quantity: line.quantity,
        type: 'stock_in',
        refType: 'StockIn',
        refId: doc._id,
        refLabel: number,
        unitCost: line.unitCost,
        note: input.supplier,
        user: actor,
      })),
      { session },
    );

    // The latest cost becomes the product's buying price (with a price-history row).
    if (input.updateBuyingPrice) {
      for (const line of lines) {
        const product = byId.get(String(line.product));
        if (product.buyingPrice === line.unitCost) continue;
        await Product.updateOne(
          { _id: line.product },
          { $set: { buyingPrice: line.unitCost } },
          { session },
        );
        await PriceChange.create(
          [
            {
              product: line.product,
              buyingPrice: line.unitCost,
              sellingPrice: product.sellingPrice,
              previousBuyingPrice: product.buyingPrice,
              previousSellingPrice: product.sellingPrice,
              source: 'stock_in',
              user: actor.id,
              userName: actor.name,
            },
          ],
          { session },
        );
      }
    }

    await logActivity({
      ...audit,
      session,
      action: 'create',
      entity: 'stock_in',
      entityId: doc._id,
      label: `${number} from ${input.supplier}`,
      after: {
        number,
        supplier: input.supplier,
        reference: input.reference,
        lines: lines.length,
        totalQuantity: doc.totalQuantity,
        totalCost: doc.totalCost,
      },
    });
    return doc;
  });

  broadcastStock(lines.map((l) => l.product)).catch(() => {});
  return serializeStockIn(receipt);
}

/** Damaged / lost / count correction. Admin only; always has a reason. */
export async function createAdjustment(input, audit) {
  const actor = { id: audit.actor.id, name: audit.actor.name };

  const movement = await withTransaction(async (session) => {
    const product = await Product.findOne({ _id: input.product, deletedAt: null })
      .select('name stock buyingPrice')
      .session(session)
      .lean();
    if (!product) throw notFound('Product not found or deleted.');

    const quantity =
      input.reason === 'count_correction'
        ? countDelta(product.stock, input.countedQuantity)
        : -input.quantity;
    if (quantity === 0) {
      throw badRequest(
        `The count matches the system: ${product.stock} in stock. Nothing to adjust.`,
        {
          countedQuantity: 'Same as current stock',
        },
      );
    }

    const [created] = await applyMovements(
      [
        {
          product: product._id,
          quantity,
          type: 'adjustment',
          refType: 'Adjustment',
          refLabel: ADJUSTMENT_REASONS[input.reason],
          reason: input.reason,
          unitCost: product.buyingPrice,
          note: input.note,
          user: actor,
        },
      ],
      { session },
    );

    await logActivity({
      ...audit,
      session,
      action: 'create',
      entity: 'stock_adjustment',
      entityId: created._id,
      label: product.name,
      before: { stock: product.stock },
      after: {
        stock: created.balanceAfter,
        change: quantity,
        reason: ADJUSTMENT_REASONS[input.reason],
        ...(input.note ? { note: input.note } : {}),
      },
    });
    return created;
  });

  broadcastStock([movement.product]).catch(() => {});
  const populated = await StockMovement.findById(movement._id)
    .populate('product', 'name sku')
    .lean();
  return serializeMovement(populated, 'admin');
}

export function movementFilter({ product, type, user, from, to }) {
  const filter = {};
  if (product) filter.product = oid(product);
  if (type) filter.type = type;
  if (user) filter.user = oid(user);
  if (from || to) {
    filter.createdAt = {};
    if (from) filter.createdAt.$gte = from;
    if (to) filter.createdAt.$lte = to;
  }
  return filter;
}

export function listMovements(query, role) {
  return paginate(StockMovement, movementFilter(query), query, {
    populate: { path: 'product', select: 'name sku' },
    map: (m) => serializeMovement(m, role),
  });
}

export async function productMovements(productId, role, limit = 20) {
  if (!(await Product.exists({ _id: productId }))) throw notFound('Product not found.');
  const rows = await StockMovement.find({ product: productId })
    .sort({ createdAt: -1, _id: -1 })
    .limit(limit)
    .lean();
  return rows.map((m) => serializeMovement({ ...m, product: null }, role));
}

export function listStockIns({ page, limit, sort, q }) {
  const filter = searchFilter(q, ['number', 'supplier', 'reference']);
  return paginate(
    StockIn,
    filter,
    { page, limit, sort },
    {
      map: (doc) => serializeStockIn(doc, { withLines: false }),
    },
  );
}

export async function getStockIn(id) {
  const doc = await StockIn.findById(id).lean();
  if (!doc) throw notFound('Stock receipt not found.');
  return serializeStockIn(doc);
}

const LOW_STOCK_FILTER = {
  deletedAt: null,
  active: true,
  $expr: { $lte: ['$stock', '$reorderLevel'] },
};

/** Products at or below their reorder level, emptiest first. */
export async function lowStock({ limit = 50 } = {}, role) {
  const rows = await Product.find(LOW_STOCK_FILTER)
    .sort({ stock: 1, name: 1 })
    .limit(limit)
    .populate('category', 'name')
    .lean();
  return rows.map((p) => serializeProduct(p, role));
}

export async function stockSummary() {
  const [low, out] = await Promise.all([
    Product.countDocuments(LOW_STOCK_FILTER),
    Product.countDocuments({ deletedAt: null, active: true, stock: { $lte: 0 } }),
  ]);
  return { lowStock: low, outOfStock: out };
}
