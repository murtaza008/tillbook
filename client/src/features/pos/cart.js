/**
 * POS cart as plain functions over plain data, so the rules are easy to test and the
 * store (cart-store.js) only has to persist and broadcast.
 *
 * cart: {
 *   lines: [{ productId, name, sku, unitPrice, quantity, discount }],  // oldest first
 *   cartDiscount: null | { type, value },
 *   customer: null | { id, name, phone },
 *   selectedId: productId | null,
 *   clientId: uuid,   // idempotency key for the next checkout
 * }
 */

export const MAX_QUANTITY = 10_000;

const newId = () =>
  globalThis.crypto?.randomUUID?.() ??
  'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });

export function emptyCart() {
  return { lines: [], cartDiscount: null, customer: null, selectedId: null, clientId: newId() };
}

/** Anything read from storage goes through here, so an old or broken value can't crash the till. */
export function sanitizeCart(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.lines)) return emptyCart();
  const lines = raw.lines.filter(
    (l) =>
      l &&
      typeof l.productId === 'string' &&
      Number.isInteger(l.quantity) &&
      l.quantity > 0 &&
      Number.isInteger(l.unitPrice),
  );
  return {
    lines,
    cartDiscount: raw.cartDiscount ?? null,
    customer: raw.customer ?? null,
    selectedId: lines.some((l) => l.productId === raw.selectedId) ? raw.selectedId : null,
    clientId: typeof raw.clientId === 'string' ? raw.clientId : newId(),
  };
}

export const quantityInCart = (cart, productId) =>
  cart.lines.find((l) => l.productId === productId)?.quantity ?? 0;

/**
 * Add one of `product` (from the POS catalogue). Refuses to go past the stock on hand.
 * Returns { cart, result: 'added' | 'limit' }.
 */
export function addProduct(cart, product, quantity = 1) {
  const existing = cart.lines.find((l) => l.productId === product.id);
  const next = (existing?.quantity ?? 0) + quantity;
  if (next > product.stock || next > MAX_QUANTITY) return { cart, result: 'limit' };

  const lines = existing
    ? cart.lines.map((l) =>
        l.productId === product.id ? { ...l, quantity: next, unitPrice: product.sellingPrice } : l,
      )
    : [
        ...cart.lines,
        {
          productId: product.id,
          name: product.name,
          sku: product.sku,
          unitPrice: product.sellingPrice,
          quantity,
          discount: null,
        },
      ];
  return { cart: { ...cart, lines, selectedId: product.id }, result: 'added' };
}

/** Set a line's quantity, clamped to 1…max. Returns { cart, result: 'ok' | 'limit' }. */
export function setQuantity(cart, productId, quantity, max = MAX_QUANTITY) {
  const limit = Math.min(max, MAX_QUANTITY);
  const wanted = Math.max(1, Math.floor(quantity) || 1);
  const clamped = Math.min(wanted, Math.max(limit, 1));
  return {
    cart: {
      ...cart,
      lines: cart.lines.map((l) => (l.productId === productId ? { ...l, quantity: clamped } : l)),
    },
    result: wanted > limit ? 'limit' : 'ok',
  };
}

export function removeLine(cart, productId) {
  const index = cart.lines.findIndex((l) => l.productId === productId);
  if (index === -1) return cart;
  const lines = cart.lines.filter((l) => l.productId !== productId);
  let { selectedId } = cart;
  if (selectedId === productId) {
    // Select the neighbour, so pressing Delete repeatedly clears the cart line by line.
    selectedId = (lines[index] ?? lines[index - 1])?.productId ?? null;
  }
  return { ...cart, lines, selectedId, cartDiscount: lines.length ? cart.cartDiscount : null };
}

export function setLineDiscount(cart, productId, discount) {
  return {
    ...cart,
    lines: cart.lines.map((l) => (l.productId === productId ? { ...l, discount } : l)),
  };
}

export const setCartDiscount = (cart, cartDiscount) => ({ ...cart, cartDiscount });
export const setCustomer = (cart, customer) => ({ ...cart, customer });
export const selectLine = (cart, productId) => ({ ...cart, selectedId: productId });

/** Move the selection up (-1) or down (+1) the cart. */
export function moveSelection(cart, step) {
  if (cart.lines.length === 0) return cart;
  const index = cart.lines.findIndex((l) => l.productId === cart.selectedId);
  const from = index === -1 ? (step > 0 ? -1 : cart.lines.length) : index;
  const to = Math.min(Math.max(from + step, 0), cart.lines.length - 1);
  return { ...cart, selectedId: cart.lines[to].productId };
}

/** Keep line prices and names in step with the latest catalogue. */
export function syncWithCatalog(cart, productsById) {
  let changed = false;
  const lines = cart.lines.map((l) => {
    const p = productsById.get(l.productId);
    if (!p || (p.sellingPrice === l.unitPrice && p.name === l.name && p.sku === l.sku)) return l;
    changed = true;
    return { ...l, unitPrice: p.sellingPrice, name: p.name, sku: p.sku };
  });
  return changed ? { ...cart, lines } : cart;
}

/** Problems that block checkout: products gone from the catalogue or short of stock. */
export function cartIssues(cart, productsById) {
  const issues = new Map();
  for (const line of cart.lines) {
    const p = productsById.get(line.productId);
    if (!p) issues.set(line.productId, { type: 'unavailable' });
    else if (line.quantity > p.stock)
      issues.set(line.productId, { type: 'stock', available: p.stock });
  }
  return issues;
}

/** The body for POST /sales. Prices are left out on purpose: the server prices the sale. */
export function saleRequest(cart, { paymentMethod, amountTendered, expectedTotal }) {
  return {
    clientId: cart.clientId,
    lines: cart.lines.map((l) => ({
      product: l.productId,
      quantity: l.quantity,
      discount: l.discount,
    })),
    cartDiscount: cart.cartDiscount,
    paymentMethod,
    amountTendered: paymentMethod === 'cash' ? amountTendered : null,
    customer: cart.customer?.id ?? null,
    expectedTotal,
  };
}
