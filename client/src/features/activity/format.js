/**
 * Turning raw activity values into something a shop owner can read. Money is stored in
 * minor units, so fields known to be money are formatted as money.
 */

const MONEY_FIELDS = new Set([
  'buyingPrice',
  'sellingPrice',
  'previousBuyingPrice',
  'previousSellingPrice',
  'unitCost',
  'total',
  'totalCost',
  'totalRefund',
  'discountTotal',
  'refund',
  'cost',
  'price',
]);

const LABELS = {
  buyingPrice: 'Cost',
  sellingPrice: 'Price',
  sku: 'SKU',
  imageUrl: 'Image',
  logoUrl: 'Logo',
  taxRate: 'Tax rate',
  invoiceNo: 'Invoice',
  totalRefund: 'Refund',
  refundMethod: 'Refunded by',
  paymentMethod: 'Payment',
  deletedAt: 'Deleted',
  isDemo: 'Demo account',
};

/** "sellingPrice" → "Price", "reorderLevel" → "Reorder level". */
export function fieldLabel(key) {
  if (LABELS[key]) return LABELS[key];
  const words = key.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/_/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1).toLowerCase();
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;

/**
 * Display text for one value. `money(minor)` and `date(iso)` are passed in so this file
 * stays free of React hooks and easy to test.
 */
export function formatValue(key, value, { money, date }) {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'number') {
    if (MONEY_FIELDS.has(key)) return money(value);
    if (key === 'taxRate') return `${value}%`;
    return value.toLocaleString('en-US');
  }
  if (typeof value === 'string') {
    if (ISO_DATE.test(value)) return date(value);
    return value;
  }
  return JSON.stringify(value, null, 2);
}

/**
 * Rows for the diff table: [{ key, label, before, after }] in a stable order, for create
 * (after only), update (both) and delete (before only).
 */
export function diffRows(changes) {
  const before = changes?.before ?? {};
  const after = changes?.after ?? {};
  const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])];
  return keys.map((key) => ({
    key,
    label: fieldLabel(key),
    before: before[key],
    after: after[key],
  }));
}

/** Where an entry's subject lives in the app, if it has a page. */
export function entityLink(entry) {
  const { entity, entityId, label } = entry;
  switch (entity) {
    case 'product':
      return entityId ? `/products?product=${entityId}` : null;
    case 'customer':
      return entityId ? `/customers/${entityId}` : null;
    case 'sale':
      return entityId ? `/sales/${entityId}` : null;
    case 'stock_in':
      return entityId ? `/stock/receipts?receipt=${entityId}` : null;
    case 'return':
      return `/returns?q=${encodeURIComponent(label.split(' ')[0])}`;
    case 'category':
      return entityId ? `/products?category=${entityId}` : null;
    case 'user':
      return '/settings/users';
    case 'settings':
      return '/settings';
    default:
      return null;
  }
}
