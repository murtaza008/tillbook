/**
 * In-memory product search for the till. The whole catalogue is loaded once, so results
 * appear as fast as the cashier types and a scanned barcode resolves without a request.
 */

const normalize = (value) => value.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '');

/** Pre-computed search text per product. Rebuild when the catalogue changes. */
export function buildIndex(products) {
  return products.map((product) => ({
    product,
    name: normalize(product.name),
    text: normalize(`${product.name} ${product.sku} ${product.barcode ?? ''} ${product.brand}`),
  }));
}

/** Exact barcode or SKU match: what a scanner types before pressing Enter. */
export function findByCode(products, code) {
  const value = code.trim();
  if (!value) return null;
  const upper = value.toUpperCase();
  return products.find((p) => p.barcode === value || p.sku === upper) ?? null;
}

function rank(entry, query, tokens) {
  const { product } = entry;
  if (product.barcode === query || product.sku === query.toUpperCase()) return 0;
  if (entry.name.startsWith(query)) return 1;
  if (product.sku.toLowerCase().startsWith(query)) return 2;
  if (tokens.every((t) => entry.name.includes(t))) return 3;
  return 4;
}

/**
 * Products matching every word of `query` (in name, SKU, barcode or brand), best matches
 * first, optionally within one category. Returns { items, total } with at most `limit` items.
 */
export function searchCatalog(index, query, { category = null, limit = 60 } = {}) {
  const q = normalize(query.trim());
  const tokens = q.split(/\s+/).filter(Boolean);
  const pool = category ? index.filter((e) => e.product.category === category) : index;

  if (tokens.length === 0) {
    return { items: pool.slice(0, limit).map((e) => e.product), total: pool.length };
  }

  const matches = [];
  for (const entry of pool) {
    if (tokens.every((t) => entry.text.includes(t))) {
      matches.push({ entry, score: rank(entry, q, tokens) });
    }
  }
  matches.sort((a, b) => a.score - b.score || a.entry.name.localeCompare(b.entry.name));
  return { items: matches.slice(0, limit).map((m) => m.entry.product), total: matches.length };
}
