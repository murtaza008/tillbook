/**
 * Pure stock-ledger arithmetic, shared by the reconcile check and tests.
 * A movement is { product, quantity } where quantity is signed (+ in, − out).
 */

/** Running balances for one product's movements, oldest first. */
export function runningBalances(movements, opening = 0) {
  let balance = opening;
  return movements.map((m) => {
    balance += m.quantity;
    return balance;
  });
}

/** Ledger total per product id. */
export function ledgerTotals(movements) {
  const totals = new Map();
  for (const m of movements) {
    const key = String(m.product);
    totals.set(key, (totals.get(key) ?? 0) + m.quantity);
  }
  return totals;
}

/**
 * Compare cached stock with the ledger. Returns one entry per product whose cached
 * `stock` differs from the sum of its movements.
 */
export function findMismatches(products, totals) {
  const out = [];
  for (const p of products) {
    const ledger = totals.get(String(p.id ?? p._id)) ?? 0;
    if (ledger !== p.stock) {
      out.push({ product: String(p.id ?? p._id), name: p.name, cached: p.stock, ledger });
    }
  }
  return out;
}

/** Change needed to bring stock from `current` to a counted quantity. */
export const countDelta = (current, counted) => counted - current;
