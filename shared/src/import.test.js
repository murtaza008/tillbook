import { describe, expect, it } from 'vitest';
import { cellMoneyText, cellText, detectMapping } from './import.js';
import { parseMoney } from './money.js';

describe('detectMapping', () => {
  it('maps common headers regardless of case, spaces and punctuation', () => {
    const headers = [
      'Item Name',
      'SKU',
      'EAN',
      'Category',
      'Brand',
      'Cost Price',
      'Sale Price',
      'Qty',
      'Min Stock',
    ];
    expect(detectMapping(headers)).toEqual({
      name: 0,
      sku: 1,
      barcode: 2,
      category: 3,
      brand: 4,
      buyingPrice: 5,
      sellingPrice: 6,
      quantity: 7,
      reorderLevel: 8,
    });
  });

  it('matches headers with extra words and uses each column once', () => {
    expect(detectMapping(['Product', 'Code', 'Price (USD)', 'Cost (USD)', 'Notes'])).toEqual({
      name: 0,
      sku: 1,
      sellingPrice: 2,
      buyingPrice: 3,
    });
  });

  it('leaves unknown columns unmapped', () => {
    expect(detectMapping(['Colour', 'Weight', ''])).toEqual({});
  });
});

describe('cell helpers', () => {
  it('keeps every digit of numeric barcodes', () => {
    expect(cellText(8901234567890)).toBe('8901234567890');
    expect(cellText('  0012345678905 ')).toBe('0012345678905');
    expect(cellText(null)).toBe('');
  });

  it('reads money written in many ways', () => {
    expect(parseMoney(cellMoneyText('$1,299.00'))).toBe(129900);
    expect(parseMoney(cellMoneyText('Rs 450'))).toBe(45000);
    expect(parseMoney(cellMoneyText(8.99))).toBe(899);
    expect(parseMoney(cellMoneyText(''))).toBeNull();
    expect(parseMoney(cellMoneyText('free'))).toBeNull();
  });
});
