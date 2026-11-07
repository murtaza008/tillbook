/**
 * Sale arithmetic shared by the POS cart and the server. The server recomputes every sale
 * with these functions from its own prices, so what the cashier sees is what gets saved.
 *
 * All amounts are integer minor units. Discounts are { type: 'amount', value: minor } or
 * { type: 'percent', value: 12.5 }.
 *
 * Per line:
 *   gross        unitPrice × quantity
 *   lineDiscount the line's own discount
 *   lineTotal    gross − lineDiscount (what the receipt shows on the line)
 *   cartShare    the line's part of the cart discount (spread by lineTotal)
 *   net          lineTotal − cartShare (revenue, before tax)
 *   taxShare     the line's part of the tax
 *   paid         net + taxShare (what a full return of the line refunds)
 */
import { allocate, percentOf, roundHalfAway } from './money.js';

export const DISCOUNT_TYPES = Object.freeze({ AMOUNT: 'amount', PERCENT: 'percent' });

/** Discount amount on `base`, never negative and never more than `base`. */
export function discountAmount(base, discount) {
  if (!discount || !(discount.value > 0) || base <= 0) return 0;
  const raw =
    discount.type === DISCOUNT_TYPES.PERCENT
      ? percentOf(base, Math.min(discount.value, 100))
      : Math.round(discount.value);
  return Math.min(Math.max(raw, 0), base);
}

/**
 * computeSale({ lines: [{ unitPrice, quantity, discount? }], cartDiscount?, taxRate? })
 * taxRate is a percentage added on top of the discounted total (0 = no tax).
 */
export function computeSale({ lines, cartDiscount = null, taxRate = 0 }) {
  const computed = lines.map((line) => {
    const gross = line.unitPrice * line.quantity;
    const lineDiscount = discountAmount(gross, line.discount);
    return { gross, lineDiscount, lineTotal: gross - lineDiscount };
  });

  const afterLineDiscounts = computed.reduce((sum, l) => sum + l.lineTotal, 0);
  const cartDiscountAmount = discountAmount(afterLineDiscounts, cartDiscount);
  const cartShares = allocate(
    cartDiscountAmount,
    computed.map((l) => l.lineTotal),
  );
  computed.forEach((l, i) => {
    l.cartShare = cartShares[i] ?? 0;
    l.net = l.lineTotal - l.cartShare;
  });

  const taxable = afterLineDiscounts - cartDiscountAmount;
  const taxTotal = taxRate > 0 ? percentOf(taxable, taxRate) : 0;
  const taxShares = allocate(
    taxTotal,
    computed.map((l) => l.net),
  );
  computed.forEach((l, i) => {
    l.taxShare = taxShares[i] ?? 0;
    l.paid = l.net + l.taxShare;
  });

  const subtotal = computed.reduce((sum, l) => sum + l.gross, 0);
  const lineDiscountTotal = computed.reduce((sum, l) => sum + l.lineDiscount, 0);
  return {
    lines: computed,
    subtotal,
    lineDiscountTotal,
    cartDiscountAmount,
    discountTotal: lineDiscountTotal + cartDiscountAmount,
    taxable,
    taxTotal,
    total: taxable + taxTotal,
    itemCount: lines.reduce((sum, l) => sum + l.quantity, 0),
  };
}

/** Cost of goods for a sale from its snapshotted unit costs. */
export function saleCost(lines) {
  return lines.reduce((sum, l) => sum + l.unitCost * l.quantity, 0);
}

/** Profit = revenue before tax − cost. Tax is collected for someone else, so it's excluded. */
export function saleProfit({ total, taxTotal = 0, costTotal }) {
  return total - taxTotal - costTotal;
}

/** Units of a sale line that can still be returned. */
export const returnableQuantity = (line) => line.quantity - (line.returnedQuantity ?? 0);

/** What a line paid, tax included: the most a full return of it can refund. */
export const linePaid = (line) => line.netTotal + (line.taxShare ?? 0);

// The part of `amount` that belongs to the first `units` of `of` units.
const cumulativeShare = (amount, units, of) => roundHalfAway((amount * units) / of);

/**
 * Refund for returning `quantity` more units of a sale line, when `line.returnedQuantity`
 * are already back. Works cumulatively, so returning every unit, in any number of returns,
 * refunds exactly what the line paid, never a cent more or less.
 *   refund: money back to the customer (tax included)
 *   net:    revenue that is reversed (what profit reports take off)
 *   tax:    tax given back
 *   cost:   cost of the goods coming back into stock (from the snapshot)
 */
export function lineRefund(line, quantity) {
  const before = line.returnedQuantity ?? 0;
  const after = before + quantity;
  const paid = linePaid(line);
  const refund =
    cumulativeShare(paid, after, line.quantity) - cumulativeShare(paid, before, line.quantity);
  const net =
    cumulativeShare(line.netTotal, after, line.quantity) -
    cumulativeShare(line.netTotal, before, line.quantity);
  return { refund, net, tax: refund - net, cost: (line.unitCost ?? 0) * quantity };
}

/**
 * Profit of a sale after its returns: revenue before tax, less what was refunded of it,
 * less the cost of the goods that stayed with the customer.
 */
export function saleProfitAfterReturns(sale) {
  const revenue = sale.total - (sale.taxTotal ?? 0) - (sale.refundedNet ?? 0);
  const cost = sale.costTotal - (sale.returnedCost ?? 0);
  return revenue - cost;
}

/** completed → partially_returned → returned, from the lines' returned quantities. */
export function saleStatusFor(lines) {
  const returned = lines.reduce((sum, l) => sum + (l.returnedQuantity ?? 0), 0);
  if (returned === 0) return 'completed';
  return lines.every((l) => returnableQuantity(l) === 0) ? 'returned' : 'partially_returned';
}

/** Change for a cash payment, or null if the customer hasn't handed over enough. */
export function changeDue(total, tendered) {
  if (!Number.isInteger(tendered) || tendered < total) return null;
  return tendered - total;
}

/**
 * Quick-cash suggestions for the checkout: the exact amount, then the next round amounts a
 * customer is likely to hand over (next whole unit, 5, 10, 20, 50, 100).
 * `digits` is the currency's minor-unit digits (USD 2, JPY 0).
 */
export function quickCashAmounts(total, digits = 2, max = 5) {
  if (!Number.isInteger(total) || total <= 0) return [];
  const unit = 10 ** digits;
  const amounts = [total];
  for (const step of [1, 5, 10, 20, 50, 100, 500, 1000]) {
    const size = step * unit;
    const next = Math.ceil(total / size) * size;
    if (next > total && !amounts.includes(next)) amounts.push(next);
    if (amounts.length >= max) break;
  }
  return amounts;
}
