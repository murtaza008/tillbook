/**
 * Spreadsheet import: the fields Tillbook understands and how column headers map to them.
 * Shared so the server detects columns and the client labels them the same way.
 */

export const IMPORT_FIELDS = Object.freeze([
  { key: 'name', label: 'Name', required: true, hint: 'Product name' },
  { key: 'sku', label: 'SKU', required: true, hint: 'Your product code, unique per product' },
  { key: 'barcode', label: 'Barcode', required: false, hint: 'EAN/UPC, optional' },
  {
    key: 'category',
    label: 'Category',
    required: false,
    hint: 'Created if new; “Uncategorized” if empty',
  },
  { key: 'brand', label: 'Brand', required: false },
  { key: 'buyingPrice', label: 'Cost', required: true, hint: 'Buying price per unit' },
  { key: 'sellingPrice', label: 'Price', required: true, hint: 'Selling price per unit' },
  { key: 'quantity', label: 'Quantity', required: false, hint: 'Units in stock' },
  { key: 'reorderLevel', label: 'Reorder level', required: false, hint: 'Low-stock threshold' },
]);

export const IMPORT_FIELD_KEYS = IMPORT_FIELDS.map((f) => f.key);

// Normalised header (lower case, letters and digits only) → field.
const SYNONYMS = {
  name: [
    'name',
    'product',
    'productname',
    'item',
    'itemname',
    'description',
    'title',
    'productdescription',
  ],
  sku: [
    'sku',
    'code',
    'itemcode',
    'productcode',
    'skucode',
    'ref',
    'article',
    'articleno',
    'partno',
    'partnumber',
    'model',
  ],
  barcode: ['barcode', 'ean', 'ean13', 'upc', 'gtin', 'barcodeno', 'barcodenumber'],
  category: ['category', 'categoryname', 'group', 'department', 'cat', 'type', 'producttype'],
  brand: ['brand', 'brandname', 'make', 'manufacturer'],
  buyingPrice: [
    'cost',
    'costprice',
    'unitcost',
    'buyingprice',
    'buyprice',
    'purchaseprice',
    'purchase',
    'cp',
    'wholesale',
    'wholesaleprice',
  ],
  sellingPrice: [
    'price',
    'sellingprice',
    'saleprice',
    'salesprice',
    'retailprice',
    'retail',
    'mrp',
    'sp',
    'unitprice',
    'rate',
    'sellprice',
  ],
  quantity: [
    'qty',
    'quantity',
    'stock',
    'onhand',
    'qtyonhand',
    'instock',
    'stockqty',
    'count',
    'units',
    'balance',
    'available',
  ],
  reorderLevel: [
    'reorderlevel',
    'reorder',
    'reorderpoint',
    'reorderqty',
    'minstock',
    'minimumstock',
    'minqty',
    'min',
    'minimum',
  ],
};

export const normalizeHeader = (header) =>
  String(header ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

/**
 * Suggest which column holds which field: { name: 0, sku: 2, … }. Exact synonym matches
 * win; then a header that starts with a synonym ("Price (USD)"). Each column is used once.
 */
export function detectMapping(headers) {
  const normalized = headers.map(normalizeHeader);
  const mapping = {};
  const used = new Set();

  const assign = (test) => {
    for (const field of IMPORT_FIELD_KEYS) {
      if (mapping[field] !== undefined) continue;
      const index = normalized.findIndex((h, i) => !used.has(i) && h && test(h, SYNONYMS[field]));
      if (index >= 0) {
        mapping[field] = index;
        used.add(index);
      }
    }
  };
  assign((h, words) => words.includes(h));
  assign((h, words) => words.some((w) => w.length >= 3 && h.startsWith(w)));
  return mapping;
}

/** Turn a spreadsheet cell into trimmed text; whole numbers keep all digits (barcodes). */
export function cellText(value) {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') {
    return Number.isInteger(value) ? value.toFixed(0) : String(value);
  }
  return String(value).trim();
}

/** "$1,299.00", "1299", 1299 → "1299.00"-ish text parseMoney can read; '' stays ''. */
export function cellMoneyText(value) {
  if (typeof value === 'number') return String(value);
  return cellText(value)
    .replace(/[^\d.,-]/g, '')
    .replace(/,(?=\d{3}(\D|$))/g, '');
}
