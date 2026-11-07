import { canSeeCost } from './visibility.js';

const id = (value) => (value ? String(value._id ?? value) : null);

/**
 * The only shape a return leaves the API in. Staff see what was refunded, never the cost
 * of the goods that came back.
 */
export function serializeReturn(doc, role, { withLines = true } = {}) {
  const admin = canSeeCost(role);
  const out = {
    id: id(doc),
    number: doc.number,
    sale: { id: id(doc.sale), invoiceNo: doc.invoiceNo },
    customer: doc.customer ? { id: id(doc.customer), name: doc.customerName } : null,
    reason: doc.reason,
    note: doc.note ?? '',
    refundMethod: doc.refundMethod,
    totalRefund: doc.totalRefund,
    refundedTax: doc.refundedTax ?? 0,
    itemCount: doc.itemCount,
    user: { id: id(doc.user), name: doc.userName },
    createdAt: doc.createdAt,
  };
  if (withLines) {
    out.lines = doc.lines.map((line) => ({
      product: id(line.product),
      name: line.name,
      sku: line.sku,
      quantity: line.quantity,
      unitPrice: line.unitPrice,
      refundAmount: line.refundAmount,
      taxAmount: line.taxAmount ?? 0,
      ...(admin ? { unitCost: line.unitCost } : {}),
    }));
  }
  if (admin) out.costTotal = doc.costTotal;
  return out;
}
