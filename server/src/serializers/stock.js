import { canSeeCost } from './visibility.js';

const id = (value) => (value ? String(value._id ?? value) : null);

function productRef(product) {
  if (product && typeof product === 'object' && 'name' in product) {
    return { id: id(product), name: product.name, sku: product.sku };
  }
  return { id: id(product), name: null, sku: null };
}

export function serializeMovement(m, role) {
  const out = {
    id: id(m),
    product: productRef(m.product),
    type: m.type,
    quantity: m.quantity,
    balanceAfter: m.balanceAfter,
    refType: m.refType,
    refId: id(m.refId),
    refLabel: m.refLabel ?? '',
    reason: m.reason ?? null,
    note: m.note ?? '',
    userName: m.userName ?? '',
    createdAt: m.createdAt,
  };
  if (canSeeCost(role)) out.unitCost = m.unitCost ?? null;
  return out;
}

/** Stock receipts are admin-only, so they always include cost. */
export function serializeStockIn(doc, { withLines = true } = {}) {
  return {
    id: id(doc),
    number: doc.number,
    supplier: doc.supplier,
    reference: doc.reference ?? '',
    note: doc.note ?? '',
    lineCount: doc.lines.length,
    totalQuantity: doc.totalQuantity,
    totalCost: doc.totalCost,
    userName: doc.userName,
    createdAt: doc.createdAt,
    ...(withLines
      ? {
          lines: doc.lines.map((line) => ({
            product: id(line.product),
            name: line.name,
            sku: line.sku,
            quantity: line.quantity,
            unitCost: line.unitCost,
            lineTotal: line.lineTotal,
          })),
        }
      : {}),
  };
}
