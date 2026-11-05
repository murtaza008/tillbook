import { describe, expect, it } from 'vitest';
import { serializePriceChange, serializeProduct } from './product.js';
import { COST_FIELDS } from './visibility.js';

const doc = {
  _id: '64b7f0f0f0f0f0f0f0f0f0f0',
  name: 'Slim power bank 10,000 mAh',
  sku: 'PB-10K-SLM',
  barcode: '8901234567890',
  category: { _id: '64b7f0f0f0f0f0f0f0f0f0f1', name: 'Power banks' },
  brand: 'Voltra',
  buyingPrice: 1800,
  sellingPrice: 2999,
  stock: 3,
  reorderLevel: 5,
  active: true,
};

describe('serializeProduct', () => {
  it('gives admins cost and margin', () => {
    const out = serializeProduct(doc, 'admin');
    expect(out).toMatchObject({ buyingPrice: 1800, marginPercent: 40, stockStatus: 'low' });
    expect(out.category).toEqual({ id: '64b7f0f0f0f0f0f0f0f0f0f1', name: 'Power banks' });
  });

  it('leaves cost fields out entirely for staff', () => {
    const out = serializeProduct(doc, 'staff');
    for (const field of COST_FIELDS) expect(out).not.toHaveProperty(field);
    expect(out.sellingPrice).toBe(2999);
  });

  it('treats an unknown role like staff', () => {
    expect(serializeProduct(doc, undefined)).not.toHaveProperty('buyingPrice');
  });

  it('strips cost from price history for staff', () => {
    const change = {
      _id: 'x',
      buyingPrice: 1800,
      previousBuyingPrice: 1700,
      sellingPrice: 2999,
      previousSellingPrice: 2799,
      source: 'manual',
    };
    const staff = serializePriceChange(change, 'staff');
    expect(staff).not.toHaveProperty('buyingPrice');
    expect(staff).not.toHaveProperty('previousBuyingPrice');
    expect(serializePriceChange(change, 'admin').buyingPrice).toBe(1800);
  });
});
