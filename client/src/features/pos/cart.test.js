import { describe, expect, it } from 'vitest';
import {
  addProduct,
  cartIssues,
  emptyCart,
  moveSelection,
  removeLine,
  saleRequest,
  sanitizeCart,
  setQuantity,
  syncWithCatalog,
} from './cart';
import { buildIndex, findByCode, searchCatalog } from './search';

const product = (id, overrides = {}) => ({
  id,
  name: `Product ${id}`,
  sku: `SKU-${id}`,
  barcode: null,
  category: 'c1',
  brand: '',
  sellingPrice: 1000,
  stock: 5,
  reorderLevel: 2,
  ...overrides,
});

describe('cart', () => {
  it('adds products, merges repeats and selects the last one added', () => {
    let cart = emptyCart();
    cart = addProduct(cart, product('a')).cart;
    cart = addProduct(cart, product('b')).cart;
    cart = addProduct(cart, product('a')).cart;
    expect(cart.lines.map((l) => [l.productId, l.quantity])).toEqual([
      ['a', 2],
      ['b', 1],
    ]);
    expect(cart.selectedId).toBe('a');
  });

  it('never goes past the stock on hand', () => {
    const p = product('a', { stock: 2 });
    let cart = addProduct(emptyCart(), p).cart;
    cart = addProduct(cart, p).cart;
    const third = addProduct(cart, p);
    expect(third.result).toBe('limit');
    expect(third.cart).toBe(cart);
    expect(addProduct(emptyCart(), product('z', { stock: 0 })).result).toBe('limit');

    const set = setQuantity(cart, 'a', 9, 2);
    expect(set.result).toBe('limit');
    expect(set.cart.lines[0].quantity).toBe(2);
    expect(setQuantity(cart, 'a', 0, 2).cart.lines[0].quantity).toBe(1);
  });

  it('selects the neighbour when the selected line is removed', () => {
    let cart = emptyCart();
    for (const id of ['a', 'b', 'c']) cart = addProduct(cart, product(id)).cart;
    cart = { ...cart, selectedId: 'b' };
    cart = removeLine(cart, 'b');
    expect(cart.selectedId).toBe('c');
    cart = removeLine(cart, 'c');
    expect(cart.selectedId).toBe('a');
  });

  it('drops the sale discount when the last line goes', () => {
    let cart = addProduct(emptyCart(), product('a')).cart;
    cart = { ...cart, cartDiscount: { type: 'percent', value: 10 } };
    expect(removeLine(cart, 'a').cartDiscount).toBeNull();
  });

  it('moves the selection within bounds', () => {
    let cart = emptyCart();
    for (const id of ['a', 'b']) cart = addProduct(cart, product(id)).cart;
    expect(moveSelection(cart, 1).selectedId).toBe('b');
    expect(moveSelection(cart, -1).selectedId).toBe('a');
    expect(moveSelection(moveSelection(cart, -1), -1).selectedId).toBe('a');
  });

  it('follows catalogue price changes and flags what can no longer be sold', () => {
    let cart = emptyCart();
    cart = addProduct(cart, product('a')).cart;
    cart = addProduct(cart, product('b')).cart;
    cart = setQuantity(cart, 'b', 4, 5).cart;
    const catalog = new Map([
      ['a', product('a', { sellingPrice: 1200 })],
      ['b', product('b', { stock: 3 })],
    ]);
    const synced = syncWithCatalog(cart, catalog);
    expect(synced.lines[0].unitPrice).toBe(1200);
    expect(syncWithCatalog(synced, catalog)).toBe(synced);

    const issues = cartIssues(synced, new Map([['b', product('b', { stock: 3 })]]));
    expect(issues.get('a')).toEqual({ type: 'unavailable' });
    expect(issues.get('b')).toEqual({ type: 'stock', available: 3 });
  });

  it('builds a sale request without prices', () => {
    let cart = addProduct(emptyCart(), product('a')).cart;
    cart = { ...cart, customer: { id: 'cust1', name: 'Priya' } };
    const body = saleRequest(cart, {
      paymentMethod: 'card',
      amountTendered: 5000,
      expectedTotal: 1000,
    });
    expect(body).toEqual({
      clientId: cart.clientId,
      lines: [{ product: 'a', quantity: 1, discount: null }],
      cartDiscount: null,
      paymentMethod: 'card',
      amountTendered: null,
      customer: 'cust1',
      expectedTotal: 1000,
    });
    expect(JSON.stringify(body)).not.toContain('unitPrice');
  });

  it('recovers from anything odd in storage', () => {
    expect(sanitizeCart(null).lines).toEqual([]);
    expect(sanitizeCart({ lines: 'nope' }).lines).toEqual([]);
    const cart = sanitizeCart({
      lines: [
        { productId: 'a', quantity: 2, unitPrice: 100 },
        { productId: 'b', quantity: -1, unitPrice: 100 },
        { productId: 'c', quantity: 1.5, unitPrice: 100 },
      ],
      selectedId: 'b',
    });
    expect(cart.lines.map((l) => l.productId)).toEqual(['a']);
    expect(cart.selectedId).toBeNull();
    expect(cart.clientId).toMatch(/^[0-9a-f-]{36}$/);
  });
});

describe('search', () => {
  const products = [
    product('1', {
      name: 'USB-C to USB-C cable 1m',
      sku: 'CBL-USBC-1M',
      barcode: '8901000000011',
      brand: 'Voltra',
    }),
    product('2', {
      name: 'Lightning cable 2m',
      sku: 'CBL-LTN-2M',
      brand: 'Voltra',
      category: 'c2',
    }),
    product('3', { name: 'Câble USB-A 1m', sku: 'CBL-USBA-1M', brand: 'Ankora' }),
  ];
  const index = buildIndex(products);

  it('finds exact barcodes and SKUs in any case', () => {
    expect(findByCode(products, ' 8901000000011 ')?.id).toBe('1');
    expect(findByCode(products, 'cbl-ltn-2m')?.id).toBe('2');
    expect(findByCode(products, '890100')).toBeNull();
  });

  it('matches every word, ignoring accents, best match first', () => {
    expect(searchCatalog(index, 'cable 1m').items.map((p) => p.id)).toEqual(['3', '1']);
    expect(searchCatalog(index, 'usb voltra').items.map((p) => p.id)).toEqual(['1']);
    expect(searchCatalog(index, 'cbl-ltn').items.map((p) => p.id)).toEqual(['2']);
    expect(searchCatalog(index, 'light').items[0].id).toBe('2');
  });

  it('filters by category and reports the full count when limited', () => {
    expect(searchCatalog(index, '', { category: 'c2' }).items.map((p) => p.id)).toEqual(['2']);
    const limited = searchCatalog(index, 'cable', { limit: 1 });
    expect(limited.items).toHaveLength(1);
    expect(limited.total).toBe(3);
  });
});
