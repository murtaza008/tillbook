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
import { allocate, percentOf } from './money.js';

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
