import { describe, expect, it } from 'vitest';
import { productSchema, productUpdateSchema, stockStatus } from './catalog.js';

const valid = {
  name: 'USB-C to USB-C cable 1m',
  sku: ' cbl usbc 1m ',
  category: '64b7f0f0f0f0f0f0f0f0f0f0',
  buyingPrice: 350,
  sellingPrice: 899,
  reorderLevel: 10,
};

describe('productSchema', () => {
  it('normalises SKU, barcode and defaults', () => {
    const parsed = productSchema.parse({ ...valid, barcode: '' });
    expect(parsed).toMatchObject({
      sku: 'CBL-USBC-1M',
      barcode: null,
      brand: '',
      active: true,
      imageUrl: '',
    });
  });

  it('treats a missing barcode as null, not an empty string', () => {
    expect(productSchema.parse(valid).barcode).toBeNull();
  });

  it('applies no defaults on partial updates', () => {
    expect(productUpdateSchema.parse({ brand: 'Ankora' })).toEqual({ brand: 'Ankora' });
    expect(productUpdateSchema.parse({ barcode: '' })).toEqual({ barcode: null });
  });

  it('rejects floats and negative money', () => {
    const result = productSchema.safeParse({ ...valid, buyingPrice: 3.5, sellingPrice: -1 });
    const fields = result.error.issues.map((i) => i.path[0]);
    expect(fields).toEqual(expect.arrayContaining(['buyingPrice', 'sellingPrice']));
  });

  it('rejects odd SKU characters and short barcodes', () => {
    const result = productSchema.safeParse({ ...valid, sku: 'ABC#1', barcode: '12' });
    const fields = result.error.issues.map((i) => i.path[0]);
    expect(fields).toEqual(expect.arrayContaining(['sku', 'barcode']));
  });
});

describe('stockStatus', () => {
  it.each([
    [0, 5, 'out'],
    [-2, 5, 'out'],
    [3, 5, 'low'],
    [5, 5, 'low'],
    [6, 5, 'in'],
    [1, 0, 'in'],
  ])('stock %i with reorder level %i is %s', (stock, level, expected) => {
    expect(stockStatus(stock, level)).toBe(expected);
  });
});
