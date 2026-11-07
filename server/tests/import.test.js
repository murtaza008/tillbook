import * as XLSX from 'xlsx';
import { beforeAll, describe, expect, it } from 'vitest';
import { ActivityLog } from '#src/models/ActivityLog.js';
import { Category } from '#src/models/Category.js';
import { Import } from '#src/models/Import.js';
import { PriceChange } from '#src/models/PriceChange.js';
import { Product } from '#src/models/Product.js';
import { StockMovement } from '#src/models/StockMovement.js';
import { reconcileStock } from '#src/services/ledger.service.js';
import { createProduct, signInAs, useTestDb } from './helpers.js';

useTestDb();

let admin;
let staff;

beforeAll(async () => {
  admin = await signInAs('admin');
  staff = await signInAs('staff');
});

const csv = (lines) => Buffer.from(lines.join('\n'), 'utf8');

function xlsx(rows) {
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(rows), 'Sheet1');
  return XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
}

const parse = (buffer, name) =>
  admin.agent.post('/api/v1/import/parse').attach('file', buffer, name);

/** Parse a file and return the body for preview/commit with the suggested mapping. */
async function prepare(buffer, name, options = {}) {
  const res = await parse(buffer, name).expect(200);
  const { fileName, rows, suggestedMapping } = res.body.data;
  return {
    fileName,
    rows,
    mapping: suggestedMapping,
    mode: 'create',
    quantityMode: 'set',
    ...options,
  };
}

const HEADER = 'Name,SKU,Barcode,Category,Brand,Cost,Price,Qty,Reorder level';

describe('template and parsing', () => {
  it('serves a template whose headers are detected automatically', async () => {
    const res = await admin.agent
      .get('/api/v1/import/template')
      .buffer(true)
      .parse((r, done) => {
        const chunks = [];
        r.on('data', (c) => chunks.push(c));
        r.on('end', () => done(null, Buffer.concat(chunks)));
      })
      .expect(200);
    expect(res.headers['content-type']).toContain('spreadsheetml');
    const workbook = XLSX.read(res.body, { type: 'buffer' });
    expect(workbook.SheetNames).toEqual(['Products', 'How to fill']);

    const parsed = await parse(csv([HEADER, 'Cable,CBL-1,,Cables,,1,2,3,4']), 'x.csv').expect(200);
    expect(Object.keys(parsed.body.data.suggestedMapping)).toHaveLength(9);
  });

  it('reads CSV as text so barcodes keep leading zeros, and skips blank rows', async () => {
    const res = await parse(
      csv([
        HEADER,
        'Cable,CBL-1,0012345678905,Cables,Voltra,3.50,8.99,24,10',
        '',
        ',,,,,,,,',
        'Charger,CHG-1,,Chargers,,$21.00,"$44.99",4,',
      ]),
      'stock.csv',
    ).expect(200);
    const { rows, headers, fileName } = res.body.data;
    expect(fileName).toBe('stock.csv');
    expect(headers[0]).toBe('Name');
    expect(rows.map((r) => r.row)).toEqual([2, 5]);
    expect(rows[0].cells[2]).toBe('0012345678905');
  });

  it('reads .xlsx and keeps every digit of numeric barcodes', async () => {
    const res = await parse(
      xlsx([
        ['Product', 'Code', 'EAN', 'Cost Price', 'Sale Price', 'Stock'],
        ['Earbuds', 'EAR-1', 8901234567890, 34, 59.99, 6],
      ]),
      'items.xlsx',
    ).expect(200);
    const { rows, suggestedMapping } = res.body.data;
    expect(suggestedMapping).toMatchObject({
      name: 0,
      sku: 1,
      barcode: 2,
      buyingPrice: 3,
      sellingPrice: 4,
      quantity: 5,
    });
    expect(rows[0].cells[2]).toBe(8901234567890);
  });

  it('rejects files that are not spreadsheets, and empty ones', async () => {
    const txt = await parse(Buffer.from('hello'), 'notes.txt').expect(400);
    expect(txt.body.error.fields).toEqual({ file: 'Unsupported file type' });
    await parse(csv(['', '']), 'empty.csv').expect(400);
    await parse(csv([HEADER]), 'headers-only.csv').expect(400);
  });

  it('is admin-only', async () => {
    await staff.agent.get('/api/v1/import/template').expect(403);
    await staff.agent
      .post('/api/v1/import/parse')
      .attach('file', csv([HEADER]), 'a.csv')
      .expect(403);
    await staff.agent.post('/api/v1/import/preview').send({}).expect(403);
    await staff.agent.post('/api/v1/import/commit').send({}).expect(403);
  });
});

describe('preview', () => {
  it('flags problems per row and saves nothing', async () => {
    await createProduct({ sku: 'PRV-EXISTS', name: 'Already here' });
    await createProduct({ sku: 'PRV-OWNER', barcode: '7000000000017', name: 'Barcode owner' });
    await createProduct({ sku: 'PRV-GONE', name: 'Old product', deletedAt: new Date() });
    const before = await Product.countDocuments();

    const body = await prepare(
      csv([
        HEADER,
        'Good cable,PRV-NEW-1,,Preview cables,,3.50,8.99,10,', // 2 create
        'Same sku again,prv-new-1,,Preview cables,,1,2,,', // 3 duplicate in file
        'Exists,PRV-EXISTS,,Cables,,1,2,,', // 4 skip (create mode)
        'No price,PRV-NOPRICE,,,,1,,,', // 5 missing price
        'Bad numbers,PRV-BAD,,,,abc,2,1.5,', // 6 invalid cost + qty
        'Stolen barcode,PRV-BC,7000000000017,,,1,2,,', // 7 barcode used elsewhere
        'Deleted,PRV-GONE,,,,1,2,,', // 8 deleted SKU
        'Loss leader,PRV-LOSS,,,,5.00,4.00,,', // 9 warning only
      ]),
      'preview.csv',
    );
    const res = await admin.agent.post('/api/v1/import/preview').send(body).expect(200);
    const byRow = Object.fromEntries(res.body.data.rows.map((r) => [r.row, r]));

    expect(byRow[2]).toMatchObject({ action: 'create', errors: [] });
    expect(byRow[2].values).toMatchObject({
      sku: 'PRV-NEW-1',
      buyingPrice: 350,
      sellingPrice: 899,
      quantity: 10,
    });
    expect(byRow[3].errors).toContain('Duplicate SKU: also on row 2');
    expect(byRow[4]).toMatchObject({ action: 'skip', reasons: ['SKU already exists'] });
    expect(byRow[5].errors).toContain('Price is missing');
    expect(byRow[6].errors).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/^Cost is not a number/),
        expect.stringMatching(/^Quantity must be a whole number/),
      ]),
    );
    expect(byRow[7].errors[0]).toMatch(/Barcode is already used by “Barcode owner”/);
    expect(byRow[8].errors[0]).toMatch(/deleted product/);
    expect(byRow[9]).toMatchObject({ action: 'create', warnings: ['Price is below cost'] });
    expect(byRow[9].values.category).toBe('Uncategorized');

    expect(res.body.data.summary).toEqual({ rows: 8, create: 2, update: 0, skip: 1, error: 5 });
    expect(res.body.data.newCategories).toEqual(
      expect.arrayContaining(['Preview cables', 'Uncategorized']),
    );
    expect(await Product.countDocuments()).toBe(before);
  });

  it('requires the required columns to be mapped', async () => {
    const body = await prepare(csv([HEADER, 'A,B,,,,1,2,,']), 'm.csv');
    delete body.mapping.sellingPrice;
    const res = await admin.agent.post('/api/v1/import/preview').send(body).expect(400);
    expect(res.body.error.fields.mapping).toMatch(/Price/);
  });
});

describe('commit', () => {
  it('creates products, categories and opening stock through the ledger', async () => {
    const body = await prepare(
      csv([
        HEADER,
        'Import cable 1m,IMP-CBL-1,4006381333900,Import cables,Voltra,3.50,8.99,24,10',
        'Import charger,IMP-CHG-1,,Import chargers,Ankora,21,44.99,0,',
        'Broken row,IMP-BAD,,,,x,1,,',
      ]),
      'catalogue.csv',
    );
    const res = await admin.agent.post('/api/v1/import/commit').send(body).expect(201);
    const result = res.body.data;
    expect(result).toMatchObject({ created: 2, updated: 0, stockMovements: 1 });
    expect(result.number).toMatch(/^IMP-\d{6}$/);
    expect(result.skipped).toEqual([
      {
        row: 4,
        sku: 'IMP-BAD',
        name: 'Broken row',
        reasons: [expect.stringMatching(/^Cost is not a number/)],
      },
    ]);

    const cable = await Product.findOne({ sku: 'IMP-CBL-1' }).populate('category').lean();
    expect(cable).toMatchObject({
      stock: 24,
      reorderLevel: 10,
      buyingPrice: 350,
      barcode: '4006381333900',
    });
    expect(cable.category.name).toBe('Import cables');
    const charger = await Product.findOne({ sku: 'IMP-CHG-1' }).lean();
    expect(charger).toMatchObject({ stock: 0, reorderLevel: 5 });

    const movement = await StockMovement.findOne({ product: cable._id }).lean();
    expect(movement).toMatchObject({
      type: 'import',
      quantity: 24,
      balanceAfter: 24,
      refLabel: result.number,
      unitCost: 350,
    });
    expect(await PriceChange.countDocuments({ product: cable._id, source: 'import' })).toBe(1);
    expect(
      await Category.countDocuments({ nameKey: { $in: ['import cables', 'import chargers'] } }),
    ).toBe(2);

    const importDoc = await Import.findOne({ number: result.number }).lean();
    expect(importDoc).toMatchObject({ fileName: 'catalogue.csv', created: 2, skipped: 1 });
    const log = await ActivityLog.findOne({ entity: 'import', entityId: importDoc._id }).lean();
    expect(log.changes.after).toMatchObject({ created: 2, stockMovements: 1 });

    const report = await reconcileStock();
    expect(
      report.mismatches.filter((m) => [String(cable._id), String(charger._id)].includes(m.product)),
    ).toEqual([]);
  });

  it('updates existing products by SKU and sets stock to the counted quantity', async () => {
    const product = await createProduct({
      sku: 'UPS-1',
      stock: 0,
      buyingPrice: 500,
      sellingPrice: 1000,
    });
    await admin.agent.post('/api/v1/stock/receipts').send({
      supplier: 'Seed supplier',
      updateBuyingPrice: false,
      lines: [{ product: String(product._id), quantity: 10, unitCost: 500 }],
    });
    const unchanged = await createProduct({
      sku: 'UPS-SAME',
      name: 'Same thing',
      stock: 0,
      buyingPrice: 100,
      sellingPrice: 200,
      reorderLevel: 5,
      brand: '',
    });
    const category = await Category.findById(unchanged.category).lean();

    const body = await prepare(
      csv([
        HEADER,
        `Renamed product,UPS-1,,Upsert cat,,5.50,12.00,4,`,
        `Same thing,UPS-SAME,,${category.name},,1.00,2.00,,5`,
      ]),
      'counts.csv',
      { mode: 'upsert', quantityMode: 'set' },
    );
    const preview = await admin.agent.post('/api/v1/import/preview').send(body).expect(200);
    expect(preview.body.data.rows.map((r) => [r.row, r.action, r.currentStock])).toEqual([
      [2, 'update', 10],
      [3, 'skip', 0],
    ]);

    const res = await admin.agent.post('/api/v1/import/commit').send(body).expect(201);
    expect(res.body.data).toMatchObject({ created: 0, updated: 1 });
    expect(res.body.data.skipped[0]).toMatchObject({ row: 3, reasons: ['No changes'] });

    const after = await Product.findById(product._id).lean();
    expect(after).toMatchObject({
      name: 'Renamed product',
      stock: 4,
      buyingPrice: 550,
      sellingPrice: 1200,
    });
    const movement = await StockMovement.findOne({ product: product._id, type: 'import' }).lean();
    expect(movement).toMatchObject({ quantity: -6, balanceAfter: 4 });
    const change = await PriceChange.findOne({ product: product._id, source: 'import' }).lean();
    expect(change).toMatchObject({ previousSellingPrice: 1000, sellingPrice: 1200 });
  });

  it('can add the quantity to current stock instead', async () => {
    const product = await createProduct({ sku: 'ADD-1', stock: 0 });
    const body = await prepare(csv([HEADER, `Added,ADD-1,,Add cat,,1,2,5,`]), 'add.csv', {
      mode: 'upsert',
      quantityMode: 'add',
    });
    await admin.agent.post('/api/v1/import/commit').send(body).expect(201);
    await admin.agent.post('/api/v1/import/commit').send(body).expect(201);
    expect((await Product.findById(product._id)).stock).toBe(10);
  });

  it('saves nothing when no row is valid', async () => {
    const before = await Import.countDocuments();
    const body = await prepare(csv([HEADER, 'Bad,NOPE-1,,,,x,y,,']), 'bad.csv');
    const res = await admin.agent.post('/api/v1/import/commit').send(body).expect(201);
    expect(res.body.data).toMatchObject({ number: null, created: 0, updated: 0 });
    expect(await Import.countDocuments()).toBe(before);
  });
});
