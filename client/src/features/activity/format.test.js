import { describe, expect, it } from 'vitest';
import { diffRows, entityLink, fieldLabel, formatValue } from './format';

const fmt = { money: (m) => `$${(m / 100).toFixed(2)}`, date: () => 'Nov 7, 2026' };

describe('activity formatting', () => {
  it('names fields the way people say them', () => {
    expect(fieldLabel('sellingPrice')).toBe('Price');
    expect(fieldLabel('reorderLevel')).toBe('Reorder level');
    expect(fieldLabel('receipt_footer')).toBe('Receipt footer');
    expect(fieldLabel('sku')).toBe('SKU');
  });

  it('formats money, percentages, booleans, dates and empties', () => {
    expect(formatValue('sellingPrice', 899, fmt)).toBe('$8.99');
    expect(formatValue('reorderLevel', 1200, fmt)).toBe('1,200');
    expect(formatValue('taxRate', 8.25, fmt)).toBe('8.25%');
    expect(formatValue('active', false, fmt)).toBe('No');
    expect(formatValue('deletedAt', '2026-11-07T10:00:00.000Z', fmt)).toBe('Nov 7, 2026');
    expect(formatValue('barcode', null, fmt)).toBe('—');
    expect(formatValue('notes', '', fmt)).toBe('—');
    expect(formatValue('newCategories', ['Cables'], fmt)).toContain('Cables');
  });

  it('builds diff rows for creates, updates and deletes', () => {
    expect(diffRows({ before: { name: 'A' }, after: { name: 'B' } })).toEqual([
      { key: 'name', label: 'Name', before: 'A', after: 'B' },
    ]);
    expect(diffRows({ before: null, after: { name: 'New' } })[0]).toMatchObject({
      before: undefined,
      after: 'New',
    });
    expect(diffRows(null)).toEqual([]);
  });

  it('links entries to their pages', () => {
    expect(entityLink({ entity: 'product', entityId: 'p1' })).toBe('/products?product=p1');
    expect(entityLink({ entity: 'sale', entityId: 's1' })).toBe('/sales/s1');
    expect(
      entityLink({ entity: 'return', entityId: 'r1', label: 'RET-000004 for INV-000010' }),
    ).toBe('/returns?q=RET-000004');
    expect(entityLink({ entity: 'import', entityId: 'i1' })).toBeNull();
  });
});
