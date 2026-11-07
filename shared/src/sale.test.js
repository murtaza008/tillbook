import { describe, expect, it } from 'vitest';
import {
  changeDue,
  computeSale,
  discountAmount,
  lineRefund,
  quickCashAmounts,
  returnableQuantity,
  saleCost,
  saleProfit,
  saleProfitAfterReturns,
  saleStatusFor,
} from './sale.js';
import { discountSchema, saleCreateSchema } from './schemas/sale.js';

const sum = (values) => values.reduce((a, b) => a + b, 0);

describe('discountAmount', () => {
  it('handles amounts and percentages', () => {
    expect(discountAmount(1000, { type: 'amount', value: 250 })).toBe(250);
    expect(discountAmount(1999, { type: 'percent', value: 10 })).toBe(200);
    expect(discountAmount(1000, { type: 'percent', value: 12.5 })).toBe(125);
  });

  it('never goes below zero or above the base', () => {
    expect(discountAmount(1000, { type: 'amount', value: 5000 })).toBe(1000);
    expect(discountAmount(1000, { type: 'percent', value: 150 })).toBe(1000);
    expect(discountAmount(1000, { type: 'amount', value: -5 })).toBe(0);
    expect(discountAmount(1000, null)).toBe(0);
    expect(discountAmount(0, { type: 'amount', value: 100 })).toBe(0);
  });
});

describe('computeSale', () => {
  it('totals a plain sale', () => {
    const sale = computeSale({
      lines: [
        { unitPrice: 899, quantity: 2 },
        { unitPrice: 4499, quantity: 1 },
      ],
    });
    expect(sale).toMatchObject({
      subtotal: 6297,
      discountTotal: 0,
      taxTotal: 0,
      total: 6297,
      itemCount: 3,
    });
    expect(sale.lines.map((l) => l.lineTotal)).toEqual([1798, 4499]);
  });

  it('applies line discounts before the cart discount', () => {
    const sale = computeSale({
      lines: [
        { unitPrice: 1000, quantity: 2, discount: { type: 'percent', value: 10 } }, // 2000 − 200
        { unitPrice: 500, quantity: 1, discount: { type: 'amount', value: 100 } }, // 500 − 100
      ],
      cartDiscount: { type: 'percent', value: 10 }, // 10% of 2200
    });
    expect(sale.lineDiscountTotal).toBe(300);
    expect(sale.cartDiscountAmount).toBe(220);
    expect(sale.discountTotal).toBe(520);
    expect(sale.total).toBe(2500 - 520);
  });

  it('spreads the cart discount across lines so the parts add up exactly', () => {
    const sale = computeSale({
      lines: [
        { unitPrice: 333, quantity: 1 },
        { unitPrice: 333, quantity: 1 },
        { unitPrice: 334, quantity: 1 },
      ],
      cartDiscount: { type: 'amount', value: 100 },
    });
    expect(sum(sale.lines.map((l) => l.cartShare))).toBe(100);
    expect(sum(sale.lines.map((l) => l.net))).toBe(sale.total);
  });

  it('adds tax on the discounted total and spreads it across lines', () => {
    const sale = computeSale({
      lines: [
        { unitPrice: 899, quantity: 2, discount: { type: 'percent', value: 10 } },
        { unitPrice: 4499, quantity: 1 },
      ],
      cartDiscount: { type: 'amount', value: 500 },
      taxRate: 8.25,
    });
    expect(sale.taxable).toBe(5617);
    expect(sale.taxTotal).toBe(463); // 463.40 rounds down
    expect(sale.total).toBe(6080);
    expect(sum(sale.lines.map((l) => l.taxShare))).toBe(463);
    expect(sum(sale.lines.map((l) => l.paid))).toBe(sale.total);
  });

  it('allows a fully discounted sale', () => {
    const sale = computeSale({
      lines: [{ unitPrice: 1000, quantity: 1 }],
      cartDiscount: { type: 'percent', value: 100 },
    });
    expect(sale.total).toBe(0);
  });

  it('caps a cart discount at the amount left after line discounts', () => {
    const sale = computeSale({
      lines: [{ unitPrice: 1000, quantity: 1, discount: { type: 'amount', value: 400 } }],
      cartDiscount: { type: 'amount', value: 9999 },
    });
    expect(sale.cartDiscountAmount).toBe(600);
    expect(sale.total).toBe(0);
  });
});

describe('profit', () => {
  it('uses snapshotted costs and leaves tax out', () => {
    const lines = [
      { unitCost: 350, quantity: 2 },
      { unitCost: 2100, quantity: 1 },
    ];
    expect(saleCost(lines)).toBe(2800);
    expect(saleProfit({ total: 6080, taxTotal: 463, costTotal: 2800 })).toBe(2817);
  });
});

describe('returns', () => {
  // 3 units, $10 each, 10% line discount → net 2700; tax 8.25% → 223; paid 2923.
  const line = (returnedQuantity = 0) => ({
    quantity: 3,
    unitCost: 400,
    netTotal: 2700,
    taxShare: 223,
    returnedQuantity,
  });

  it('refunds exactly what the line paid, however the units come back', () => {
    const allAtOnce = lineRefund(line(0), 3);
    expect(allAtOnce).toEqual({ refund: 2923, net: 2700, tax: 223, cost: 1200 });

    const oneByOne = [0, 1, 2].map((done) => lineRefund(line(done), 1));
    expect(sum(oneByOne.map((r) => r.refund))).toBe(2923);
    expect(sum(oneByOne.map((r) => r.net))).toBe(2700);
    expect(oneByOne.map((r) => r.refund)).toEqual([974, 975, 974]);

    const twoThenOne = [lineRefund(line(0), 2), lineRefund(line(2), 1)];
    expect(sum(twoThenOne.map((r) => r.refund))).toBe(2923);
  });

  it('reports what is still returnable and the sale status', () => {
    expect(returnableQuantity(line(1))).toBe(2);
    expect(saleStatusFor([line(0), { quantity: 1 }])).toBe('completed');
    expect(saleStatusFor([line(1), { quantity: 1 }])).toBe('partially_returned');
    expect(saleStatusFor([line(3), { quantity: 1, returnedQuantity: 1 }])).toBe('returned');
  });

  it('calculates profit after returns from snapshots', () => {
    // Sale: two lines, total 6080 incl. 463 tax, cost 2800 → profit 2817.
    const sale = { total: 6080, taxTotal: 463, costTotal: 2800 };
    expect(saleProfitAfterReturns(sale)).toBe(2817);

    // One unit returned: 1486 of revenue and 350 of cost come back.
    const afterReturn = { ...sale, refundedNet: 743, returnedCost: 350 };
    expect(saleProfitAfterReturns(afterReturn)).toBe(2817 - 743 + 350);

    // Everything returned: no revenue, no cost, no profit.
    const fullyReturned = { ...sale, refundedNet: 6080 - 463, returnedCost: 2800 };
    expect(saleProfitAfterReturns(fullyReturned)).toBe(0);
  });
});

describe('cash helpers', () => {
  it('works out change, or null when short', () => {
    expect(changeDue(2450, 3000)).toBe(550);
    expect(changeDue(2450, 2450)).toBe(0);
    expect(changeDue(2450, 2000)).toBeNull();
    expect(changeDue(2450, null)).toBeNull();
  });

  it('suggests the exact amount and the next round notes', () => {
    expect(quickCashAmounts(2450)).toEqual([2450, 2500, 3000, 4000, 5000]);
    expect(quickCashAmounts(2000)).toEqual([2000, 5000, 10000, 50000, 100000]);
    expect(quickCashAmounts(1250, 0)).toEqual([1250, 1260, 1300, 1500, 2000]);
    expect(quickCashAmounts(0)).toEqual([]);
  });
});

describe('sale schemas', () => {
  const id = 'a'.repeat(24);

  it('accepts percentages with up to two decimals only', () => {
    expect(discountSchema.safeParse({ type: 'percent', value: 12.5 }).success).toBe(true);
    expect(discountSchema.safeParse({ type: 'percent', value: 33.33 }).success).toBe(true);
    expect(discountSchema.safeParse({ type: 'percent', value: 10.005 }).success).toBe(false);
    expect(discountSchema.safeParse({ type: 'percent', value: 0 }).success).toBe(false);
    expect(discountSchema.safeParse({ type: 'amount', value: 12.5 }).success).toBe(false);
  });

  it('requires the amount received for cash', () => {
    const result = saleCreateSchema.safeParse({
      lines: [{ product: id, quantity: 1 }],
      paymentMethod: 'cash',
    });
    expect(result.success).toBe(false);
    expect(result.error.issues[0].path).toEqual(['amountTendered']);
  });

  it('refuses the same product twice', () => {
    const result = saleCreateSchema.safeParse({
      lines: [
        { product: id, quantity: 1 },
        { product: id, quantity: 2 },
      ],
      paymentMethod: 'card',
    });
    expect(result.success).toBe(false);
    expect(result.error.issues[0].path).toEqual(['lines', 1, 'product']);
  });
});
