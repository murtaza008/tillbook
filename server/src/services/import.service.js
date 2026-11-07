import * as XLSX from 'xlsx';
import { cellMoneyText, cellText, detectMapping } from '@tillbook/shared/import';
import { parseMoney } from '@tillbook/shared/money';
import {
  IMPORT_MAX_COLUMNS,
  IMPORT_MAX_ROWS,
  barcodeField,
  skuField,
} from '@tillbook/shared/schemas';
import { withTransaction } from '#src/lib/db.js';
import { broadcastCatalogChanged } from '#src/lib/realtime.js';
import { badRequest } from '#src/lib/errors.js';
import { Category } from '#src/models/Category.js';
import { nextNumber } from '#src/models/Counter.js';
import { Import } from '#src/models/Import.js';
import { PriceChange } from '#src/models/PriceChange.js';
import { Product } from '#src/models/Product.js';
import { logActivity } from './activity.service.js';
import { applyBulkStockChanges } from './ledger.service.js';
import { getSettings } from './settings.service.js';

const DEFAULT_CATEGORY = 'Uncategorized';

// ---------------------------------------------------------------- parsing

/**
 * Read the first sheet of an .xlsx/.xls/.csv file. CSV cells stay text so barcodes keep
 * their leading zeros; Excel cells keep their types (numbers stay numbers).
 * Returns { sheetName, headers, rows: [{ row, cells }], suggestedMapping }.
 */
export function parseWorkbook(buffer, fileName = '') {
  const isCsv = /\.csv$/i.test(fileName);
  let workbook;
  try {
    workbook = XLSX.read(buffer, { type: 'buffer', raw: isCsv, cellDates: false, dense: true });
  } catch {
    throw badRequest('This file could not be read. Save it as .xlsx or .csv and try again.');
  }
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) throw badRequest('The file has no sheets.');

  const matrix = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], {
    header: 1,
    raw: true,
    defval: '',
    blankrows: true,
  });
  const isBlank = (row) => !row || row.every((v) => cellText(v) === '');

  const headerIndex = matrix.findIndex((row) => !isBlank(row));
  if (headerIndex < 0) throw badRequest('The file is empty.');

  const headers = matrix[headerIndex].slice(0, IMPORT_MAX_COLUMNS).map(cellText);
  const rows = [];
  for (let i = headerIndex + 1; i < matrix.length; i += 1) {
    if (isBlank(matrix[i])) continue;
    rows.push({
      row: i + 1, // spreadsheet row number, as the user sees it
      cells: matrix[i]
        .slice(0, IMPORT_MAX_COLUMNS)
        .map((v) => (typeof v === 'number' || typeof v === 'boolean' ? v : cellText(v))),
    });
  }
  if (rows.length === 0) throw badRequest('The file has a header row but no products under it.');
  if (rows.length > IMPORT_MAX_ROWS) {
    throw badRequest(
      `The file has ${rows.length} rows. Import at most ${IMPORT_MAX_ROWS} at a time by splitting it.`,
    );
  }
  return { sheetName, headers, rows, suggestedMapping: detectMapping(headers) };
}

/** Blank template with the expected headers and a sheet that explains each column. */
export function buildTemplate({ defaultReorderLevel = 5 } = {}) {
  const headers = [
    'Name',
    'SKU',
    'Barcode',
    'Category',
    'Brand',
    'Cost',
    'Price',
    'Qty',
    'Reorder level',
  ];
  const products = XLSX.utils.aoa_to_sheet([headers]);
  products['!cols'] = [
    { wch: 36 },
    { wch: 16 },
    { wch: 16 },
    { wch: 18 },
    { wch: 14 },
    { wch: 10 },
    { wch: 10 },
    { wch: 8 },
    { wch: 14 },
  ];

  const help = XLSX.utils.aoa_to_sheet([
    ['Column', 'Required', 'What to enter', 'Example'],
    ['Name', 'Yes', 'Product name as shown on receipts', 'USB-C to USB-C cable 1m'],
    ['SKU', 'Yes', 'Your product code. Must be unique.', 'CBL-USBC-1M'],
    [
      'Barcode',
      'No',
      'EAN or UPC. Format the column as Text to keep leading zeros.',
      '8901234567890',
    ],
    ['Category', 'No', 'Created if it does not exist yet. Empty means Uncategorized.', 'Cables'],
    ['Brand', 'No', '', 'Voltra'],
    ['Cost', 'Yes', 'Buying price per unit', '3.50'],
    ['Price', 'Yes', 'Selling price per unit', '8.99'],
    ['Qty', 'No', 'Units in stock now', '24'],
    [
      'Reorder level',
      'No',
      `Flag as low stock at or below this. Default ${defaultReorderLevel}.`,
      '10',
    ],
    [],
    ['Fill in the Products sheet, one product per row, then upload this file in Tillbook.'],
  ]);
  help['!cols'] = [{ wch: 14 }, { wch: 10 }, { wch: 60 }, { wch: 26 }];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, products, 'Products');
  XLSX.utils.book_append_sheet(workbook, help, 'How to fill');
  return XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
}

// ---------------------------------------------------------------- analysis

function readInteger(raw, label, errors, { min = 0 } = {}) {
  const text = cellText(raw).replace(/,/g, '');
  if (text === '') return null;
  const n = Number(text);
  if (!Number.isInteger(n)) {
    errors.push(`${label} must be a whole number (got “${cellText(raw)}”)`);
    return null;
  }
  if (n < min) {
    errors.push(`${label} can’t be negative`);
    return null;
  }
  return n;
}

function readMoney(raw, label, errors, digits) {
  const text = cellText(raw);
  if (text === '') {
    errors.push(`${label} is missing`);
    return null;
  }
  const minor = parseMoney(cellMoneyText(raw), digits);
  if (minor === null) {
    errors.push(`${label} is not a number (got “${text}”)`);
    return null;
  }
  if (minor < 0) {
    errors.push(`${label} can’t be negative`);
    return null;
  }
  return minor;
}

function parseRow({ row, cells }, mapping, digits) {
  const get = (field) => (mapping[field] === undefined ? '' : (cells[mapping[field]] ?? ''));
  const errors = [];
  const warnings = [];

  const name = cellText(get('name'));
  if (!name) errors.push('Name is missing');
  else if (name.length < 2 || name.length > 120) errors.push('Name must be 2–120 characters');

  let sku = null;
  const skuText = cellText(get('sku'));
  if (!skuText) errors.push('SKU is missing');
  else {
    const parsed = skuField.safeParse(skuText);
    if (parsed.success) sku = parsed.data;
    else errors.push(`SKU “${skuText}”: ${parsed.error.issues[0].message.toLowerCase()}`);
  }

  let barcode = null;
  const barcodeText = cellText(get('barcode'));
  if (barcodeText) {
    const parsed = barcodeField.safeParse(barcodeText);
    if (parsed.success) barcode = parsed.data;
    else errors.push(`Barcode “${barcodeText}”: ${parsed.error.issues[0].message.toLowerCase()}`);
  }

  const category = cellText(get('category')).slice(0, 40) || DEFAULT_CATEGORY;
  const brand = cellText(get('brand')).slice(0, 60);
  const buyingPrice = readMoney(get('buyingPrice'), 'Cost', errors, digits);
  const sellingPrice = readMoney(get('sellingPrice'), 'Price', errors, digits);
  const quantity = readInteger(get('quantity'), 'Quantity', errors);
  const reorderLevel = readInteger(get('reorderLevel'), 'Reorder level', errors);

  if (buyingPrice !== null && sellingPrice !== null && sellingPrice < buyingPrice) {
    warnings.push('Price is below cost');
  }
  return {
    row,
    values: {
      name,
      sku,
      barcode,
      category,
      brand,
      buyingPrice,
      sellingPrice,
      quantity,
      reorderLevel,
    },
    errors,
    warnings,
    reasons: [],
  };
}

/**
 * Decide what happens to every row: create, update, skip (with reasons) or error.
 * Pure reads; runs again inside the commit transaction so the result can't go stale.
 */
async function analyze({ mapping, mode, quantityMode, rows }, { session, digits = 2 } = {}) {
  const parsed = rows.map((r) => parseRow(r, mapping, digits));

  // Duplicates inside the file: the first one wins, later ones are errors.
  const firstSku = new Map();
  const firstBarcode = new Map();
  for (const item of parsed) {
    const { sku, barcode } = item.values;
    if (sku) {
      if (firstSku.has(sku)) item.errors.push(`Duplicate SKU: also on row ${firstSku.get(sku)}`);
      else firstSku.set(sku, item.row);
    }
    if (barcode) {
      if (firstBarcode.has(barcode)) {
        item.errors.push(`Duplicate barcode: also on row ${firstBarcode.get(barcode)}`);
      } else firstBarcode.set(barcode, item.row);
    }
  }

  const skus = [...firstSku.keys()];
  const barcodes = [...firstBarcode.keys()];
  // Sequential on purpose: a transaction session can't run operations in parallel.
  const existingBySku = await Product.find({ sku: { $in: skus } })
    .session(session)
    .lean();
  const existingByBarcode = await Product.find({ barcode: { $in: barcodes } })
    .select('sku name barcode')
    .session(session)
    .lean();
  const categories = await Category.find().select('name nameKey').session(session).lean();
  const skuMap = new Map(existingBySku.map((p) => [p.sku, p]));
  const barcodeMap = new Map(existingByBarcode.map((p) => [p.barcode, p]));
  const categoryMap = new Map(categories.map((c) => [c.nameKey, c]));

  for (const item of parsed) {
    const v = item.values;
    const existing = v.sku ? skuMap.get(v.sku) : null;
    const barcodeOwner = v.barcode ? barcodeMap.get(v.barcode) : null;
    if (barcodeOwner && barcodeOwner.sku !== v.sku) {
      item.errors.push(`Barcode is already used by “${barcodeOwner.name}” (${barcodeOwner.sku})`);
    }

    if (item.errors.length > 0) {
      item.action = 'error';
      continue;
    }
    if (!existing) {
      item.action = 'create';
      continue;
    }
    if (existing.deletedAt) {
      item.action = 'error';
      item.errors.push(`SKU belongs to the deleted product “${existing.name}”. Restore it first.`);
      continue;
    }
    if (mode === 'create') {
      item.action = 'skip';
      item.reasons.push('SKU already exists');
      continue;
    }

    item.existing = existing;
    item.currentStock = existing.stock;
    const targetStock =
      v.quantity === null
        ? existing.stock
        : quantityMode === 'set'
          ? v.quantity
          : existing.stock + v.quantity;
    const categoryKey = v.category.toLowerCase();
    const changed =
      existing.name !== v.name ||
      (existing.barcode ?? null) !== v.barcode ||
      String(existing.category) !== String(categoryMap.get(categoryKey)?._id ?? '') ||
      (existing.brand ?? '') !== v.brand ||
      existing.buyingPrice !== v.buyingPrice ||
      existing.sellingPrice !== v.sellingPrice ||
      (v.reorderLevel !== null && existing.reorderLevel !== v.reorderLevel) ||
      targetStock !== existing.stock;
    if (!changed) {
      item.action = 'skip';
      item.reasons.push('No changes');
    } else {
      item.action = 'update';
    }
  }

  const newCategories = [
    ...new Set(
      parsed
        .filter((i) => i.action === 'create' || i.action === 'update')
        .map((i) => i.values.category)
        .filter((name) => !categoryMap.has(name.toLowerCase())),
    ),
  ].filter(
    (name, index, all) => all.findIndex((n) => n.toLowerCase() === name.toLowerCase()) === index,
  );

  const count = (action) => parsed.filter((i) => i.action === action).length;
  return {
    items: parsed,
    categoryMap,
    newCategories,
    summary: {
      rows: parsed.length,
      create: count('create'),
      update: count('update'),
      skip: count('skip'),
      error: count('error'),
    },
  };
}

const previewRow = (item) => ({
  row: item.row,
  action: item.action,
  values: item.values,
  currentStock: item.currentStock ?? null,
  errors: item.errors,
  warnings: item.warnings,
  reasons: item.reasons,
});

export async function previewImport(input) {
  const result = await analyze(input);
  return {
    summary: result.summary,
    newCategories: result.newCategories,
    rows: result.items.map(previewRow),
  };
}

// ---------------------------------------------------------------- commit

/**
 * Import everything that is valid in one transaction. Rows with problems are skipped and
 * reported; if anything unexpected fails, nothing at all is saved.
 */
export async function commitImport(input, audit) {
  const actor = { id: audit.actor.id, name: audit.actor.name };
  const { defaultReorderLevel } = await getSettings();

  const outcome = await withTransaction(async (session) => {
    const { items, categoryMap, newCategories, summary } = await analyze(input, { session });
    const toCreate = items.filter((i) => i.action === 'create');
    const toUpdate = items.filter((i) => i.action === 'update');
    if (toCreate.length + toUpdate.length === 0) {
      return { number: null, summary, items };
    }

    const number = await nextNumber('import', 'IMP', { session });
    const [importDoc] = await Import.create(
      [
        {
          number,
          fileName: input.fileName,
          mode: input.mode,
          quantityMode: input.quantityMode,
          rows: summary.rows,
          created: toCreate.length,
          updated: toUpdate.length,
          skipped: summary.skip + summary.error,
          user: actor.id,
          userName: actor.name,
        },
      ],
      { session },
    );

    // Categories that don't exist yet.
    if (newCategories.length > 0) {
      const created = await Category.insertMany(
        newCategories.map((name) => ({ name, nameKey: name.toLowerCase() })),
        { session },
      );
      for (const c of created) categoryMap.set(c.nameKey, c);
    }
    const categoryId = (name) => categoryMap.get(name.toLowerCase())._id;

    // New products start at 0; their opening stock goes through the ledger below.
    const createdProducts = await Product.insertMany(
      toCreate.map(({ values: v }) => ({
        name: v.name,
        sku: v.sku,
        barcode: v.barcode,
        category: categoryId(v.category),
        brand: v.brand,
        buyingPrice: v.buyingPrice,
        sellingPrice: v.sellingPrice,
        reorderLevel: v.reorderLevel ?? defaultReorderLevel,
        stock: 0,
      })),
      { session },
    );

    if (toUpdate.length > 0) {
      await Product.bulkWrite(
        toUpdate.map(({ existing, values: v }) => ({
          updateOne: {
            filter: { _id: existing._id },
            update: {
              $set: {
                name: v.name,
                barcode: v.barcode,
                category: categoryId(v.category),
                brand: v.brand,
                buyingPrice: v.buyingPrice,
                sellingPrice: v.sellingPrice,
                ...(v.reorderLevel !== null ? { reorderLevel: v.reorderLevel } : {}),
              },
            },
          },
        })),
        { session },
      );
    }

    const priceRows = [
      ...createdProducts.map((p) => ({
        product: p._id,
        buyingPrice: p.buyingPrice,
        sellingPrice: p.sellingPrice,
        source: 'import',
        user: actor.id,
        userName: actor.name,
      })),
      ...toUpdate
        .filter(
          ({ existing, values: v }) =>
            existing.buyingPrice !== v.buyingPrice || existing.sellingPrice !== v.sellingPrice,
        )
        .map(({ existing, values: v }) => ({
          product: existing._id,
          buyingPrice: v.buyingPrice,
          sellingPrice: v.sellingPrice,
          previousBuyingPrice: existing.buyingPrice,
          previousSellingPrice: existing.sellingPrice,
          source: 'import',
          user: actor.id,
          userName: actor.name,
        })),
    ];
    if (priceRows.length > 0) await PriceChange.insertMany(priceRows, { session });

    const ledgerBase = {
      type: 'import',
      refType: 'Import',
      refId: importDoc._id,
      refLabel: number,
      note: input.fileName,
      user: actor,
    };
    const stockChanges = [
      ...toCreate
        .map((item, index) => ({ item, product: createdProducts[index] }))
        .filter(({ item }) => item.values.quantity)
        .map(({ item, product }) => ({
          ...ledgerBase,
          product: product._id,
          from: 0,
          to: item.values.quantity,
          unitCost: item.values.buyingPrice,
        })),
      ...toUpdate
        .filter((item) => item.values.quantity !== null)
        .map((item) => ({
          ...ledgerBase,
          product: item.existing._id,
          from: item.existing.stock,
          to:
            input.quantityMode === 'set'
              ? item.values.quantity
              : item.existing.stock + item.values.quantity,
          unitCost: item.values.buyingPrice,
        })),
    ];
    const movements = await applyBulkStockChanges(stockChanges, { session });

    await logActivity({
      ...audit,
      session,
      action: 'create',
      entity: 'import',
      entityId: importDoc._id,
      label: `${number}${input.fileName ? ` · ${input.fileName}` : ''}`,
      after: {
        number,
        fileName: input.fileName,
        mode: input.mode,
        created: toCreate.length,
        updated: toUpdate.length,
        skipped: summary.skip + summary.error,
        newCategories,
        stockMovements: movements.length,
      },
    });

    return { number, summary, items, movements: movements.length, newCategories };
  });
  if (outcome.number) broadcastCatalogChanged();

  return {
    number: outcome.number,
    created: outcome.summary.create,
    updated: outcome.summary.update,
    stockMovements: outcome.movements ?? 0,
    newCategories: outcome.newCategories ?? [],
    skipped: outcome.items
      .filter((i) => i.action === 'skip' || i.action === 'error')
      .map((i) => ({
        row: i.row,
        sku: i.values.sku,
        name: i.values.name,
        reasons: [...i.errors, ...i.reasons],
      })),
  };
}
