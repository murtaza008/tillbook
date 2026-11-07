import { lineRefund, saleProfitAfterReturns } from '@tillbook/shared/sale';
import { canSeeCost } from './visibility.js';

const id = (value) => (value ? String(value._id ?? value) : null);

export function serializeSaleLine(line, role) {
  const out = {
    product: id(line.product),
    name: line.name,
    sku: line.sku,
    quantity: line.quantity,
    unitPrice: line.unitPrice,
    discount: line.discount ? { type: line.discount.type, value: line.discount.value } : null,
    lineDiscount: line.lineDiscount ?? 0,
    lineTotal: line.lineTotal,
    cartDiscountShare: line.cartDiscountShare ?? 0,
    taxShare: line.taxShare ?? 0,
    netTotal: line.netTotal,
    returnedQuantity: line.returnedQuantity ?? 0,
  };
  if (canSeeCost(role)) {
    out.unitCost = line.unitCost;
    // After returns: what was refunded of the revenue and the cost of what came back.
    const back = line.returnedQuantity
      ? lineRefund({ ...line, returnedQuantity: 0 }, line.returnedQuantity)
      : { net: 0, cost: 0 };
    out.profit = line.netTotal - back.net - (line.unitCost * line.quantity - back.cost);
  }
  return out;
}

function customerRef(sale) {
  if (!sale.customer) return null;
  const populated = typeof sale.customer === 'object' && 'name' in sale.customer;
  return {
    id: id(sale.customer),
    name: populated ? sale.customer.name : sale.customerName,
    phone: populated ? (sale.customer.phone ?? '') : '',
  };
}

/** The only shape a sale leaves the API in. Staff never get unit cost, cost or profit. */
export function serializeSale(sale, role) {
  const out = {
    id: id(sale),
    invoiceNo: sale.invoiceNo,
    lines: sale.lines.map((line) => serializeSaleLine(line, role)),
    subtotal: sale.subtotal,
    lineDiscountTotal: sale.lineDiscountTotal ?? 0,
    cartDiscount: sale.cartDiscount
      ? { type: sale.cartDiscount.type, value: sale.cartDiscount.value }
      : null,
    cartDiscountAmount: sale.cartDiscountAmount ?? 0,
    discountTotal: sale.discountTotal ?? 0,
    taxRate: sale.taxRate ?? 0,
    taxTotal: sale.taxTotal ?? 0,
    total: sale.total,
    itemCount: sale.itemCount,
    paymentMethod: sale.paymentMethod,
    amountTendered: sale.amountTendered,
    change: sale.change ?? 0,
    customer: customerRef(sale),
    cashier: { id: id(sale.cashier), name: sale.cashierName },
    status: sale.status,
    refundedTotal: sale.refundedTotal ?? 0,
    note: sale.note ?? '',
    createdAt: sale.createdAt,
  };
  if (canSeeCost(role)) {
    out.costTotal = sale.costTotal;
    out.returnedCost = sale.returnedCost ?? 0;
    out.profit = saleProfitAfterReturns(sale);
  }
  return out;
}

/** Compact row for the sales list (no lines). */
export function serializeSaleRow(sale, role) {
  const out = {
    id: id(sale),
    invoiceNo: sale.invoiceNo,
    createdAt: sale.createdAt,
    customer: sale.customer ? { id: id(sale.customer), name: sale.customerName } : null,
    cashier: { id: id(sale.cashier), name: sale.cashierName },
    itemCount: sale.itemCount,
    total: sale.total,
    paymentMethod: sale.paymentMethod,
    status: sale.status,
    refundedTotal: sale.refundedTotal ?? 0,
  };
  if (canSeeCost(role)) out.profit = saleProfitAfterReturns(sale);
  return out;
}
