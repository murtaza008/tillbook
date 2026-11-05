import { findMismatches, ledgerTotals } from '@tillbook/shared/ledger';
import { insufficientStock, notFound } from '#src/lib/errors.js';
import { Product } from '#src/models/Product.js';
import { StockMovement } from '#src/models/StockMovement.js';

/**
 * The only code that changes Product.stock. For each entry it atomically moves the cached
 * stock and writes the StockMovement that explains it, inside the caller's transaction.
 *
 * Decreases use a conditional update ({ stock: { $gte: n } }), so two tills selling the last
 * item at the same moment can't both succeed: the second one matches nothing and the whole
 * transaction is rolled back.
 *
 * entry: { product, quantity (signed), type, refType?, refId?, refLabel?, unitCost?, reason?,
 *          note?, user: { id, name } }
 * Returns the created movements in order.
 */
export async function applyMovements(entries, { session }) {
  if (!session) throw new Error('applyMovements must run inside a transaction');
  const created = [];

  for (const entry of entries) {
    if (!Number.isInteger(entry.quantity) || entry.quantity === 0) {
      throw new Error(`Invalid movement quantity: ${entry.quantity}`);
    }
    const filter = { _id: entry.product, deletedAt: null };
    if (entry.quantity < 0) filter.stock = { $gte: -entry.quantity };

    const product = await Product.findOneAndUpdate(
      filter,
      { $inc: { stock: entry.quantity } },
      { returnDocument: 'after', session, projection: { stock: 1, name: 1 } },
    );

    if (!product) {
      const current = await Product.findById(entry.product)
        .select('name stock deletedAt')
        .session(session)
        .lean();
      if (!current || current.deletedAt) throw notFound('Product not found or deleted.');
      throw insufficientStock(
        `Only ${current.stock} of “${current.name}” in stock. You tried to take ${-entry.quantity}.`,
        { productId: String(current._id), available: current.stock, requested: -entry.quantity },
      );
    }

    const [movement] = await StockMovement.create(
      [
        {
          product: product._id,
          type: entry.type,
          quantity: entry.quantity,
          balanceAfter: product.stock,
          refType: entry.refType ?? null,
          refId: entry.refId ?? null,
          refLabel: entry.refLabel ?? '',
          unitCost: entry.unitCost ?? null,
          reason: entry.reason ?? null,
          note: entry.note ?? '',
          user: entry.user?.id ?? null,
          userName: entry.user?.name ?? '',
        },
      ],
      { session },
    );
    created.push(movement);
  }
  return created;
}

/**
 * Recalculate stock from the ledger and compare with the cached value on every product.
 * With { fix: true } the cache is overwritten with the ledger total.
 */
export async function reconcileStock({ fix = false } = {}) {
  const [movements, products] = await Promise.all([
    StockMovement.aggregate([{ $group: { _id: '$product', quantity: { $sum: '$quantity' } } }]),
    Product.find().select('name sku stock').lean(),
  ]);
  const totals = ledgerTotals(movements.map((m) => ({ product: m._id, quantity: m.quantity })));
  const mismatches = findMismatches(products, totals);

  if (fix) {
    for (const m of mismatches) {
      await Product.updateOne({ _id: m.product }, { $set: { stock: m.ledger } });
    }
  }
  return { checked: products.length, mismatches, fixed: fix ? mismatches.length : 0 };
}
