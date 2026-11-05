import { describe, expect, it } from 'vitest';
import { countDelta, findMismatches, ledgerTotals, runningBalances } from './ledger.js';

describe('stock ledger', () => {
  const movements = [
    { product: 'a', quantity: 24 }, // stock in
    { product: 'a', quantity: -3 }, // sale
    { product: 'b', quantity: 10 },
    { product: 'a', quantity: 1 }, // return
    { product: 'a', quantity: -2 }, // damaged
    { product: 'b', quantity: -10 },
  ];

  it('computes running balances in order', () => {
    const forA = movements.filter((m) => m.product === 'a');
    expect(runningBalances(forA)).toEqual([24, 21, 22, 20]);
    expect(runningBalances([], 5)).toEqual([]);
  });

  it('totals movements per product', () => {
    const totals = ledgerTotals(movements);
    expect(totals.get('a')).toBe(20);
    expect(totals.get('b')).toBe(0);
  });

  it('reports products whose cached stock disagrees with the ledger', () => {
    const totals = ledgerTotals(movements);
    const products = [
      { id: 'a', name: 'Cable', stock: 20 },
      { id: 'b', name: 'Charger', stock: 2 },
      { id: 'c', name: 'Never moved', stock: 0 },
      { id: 'd', name: 'Edited by hand', stock: 7 },
    ];
    expect(findMismatches(products, totals)).toEqual([
      { product: 'b', name: 'Charger', cached: 2, ledger: 0 },
      { product: 'd', name: 'Edited by hand', cached: 7, ledger: 0 },
    ]);
  });

  it('turns a physical count into a signed change', () => {
    expect(countDelta(12, 10)).toBe(-2);
    expect(countDelta(0, 4)).toBe(4);
    expect(countDelta(5, 5)).toBe(0);
  });
});
