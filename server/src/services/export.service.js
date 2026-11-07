import ExcelJS from 'exceljs';
import { currencyDigits } from '@tillbook/shared/money';
import { getSettings } from './settings.service.js';

/**
 * Excel exports of the reports. Money is written as real numbers in major units with the
 * shop's currency format (so sums and charts work in Excel), margins as fractions with a %
 * format, dates as real dates. Row 1 is the header, frozen and filterable; the last row is
 * the total. A second sheet says what the report covers and what each column means.
 */

const HEADER_FILL = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF5F5F4' } };
const BORDER = { style: 'thin', color: { argb: 'FFD6D3D1' } };

function currencyFormat(currency) {
  const symbol =
    new Intl.NumberFormat('en-US', { style: 'currency', currency })
      .formatToParts(0)
      .find((p) => p.type === 'currency')?.value ?? currency;
  const digits = currencyDigits(currency);
  const number = digits ? `#,##0.${'0'.repeat(digits)}` : '#,##0';
  const quoted = `"${symbol.replaceAll('"', '')}"`;
  return { format: `${quoted}${number};-${quoted}${number}`, divisor: 10 ** digits };
}

const utcDate = (day) => {
  const [y, m, d = 1] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
};

/**
 * columns: [{ header, key, width, type: 'money' | 'int' | 'percent' | 'date' | 'month' | 'text' }]
 * rows: objects keyed by column key (money in minor units, percent as 12.5 for 12.5%).
 */
function addTable(workbook, name, columns, rows, totals, money) {
  const sheet = workbook.addWorksheet(name, { views: [{ state: 'frozen', ySplit: 1 }] });
  sheet.columns = columns.map(({ header, key, width }) => ({ header, key, width }));

  const value = (col, raw) => {
    if (raw === null || raw === undefined) return null;
    switch (col.type) {
      case 'money':
        return raw / money.divisor;
      case 'percent':
        return raw / 100;
      case 'date':
      case 'month':
        return utcDate(raw);
      default:
        return raw;
    }
  };

  for (const row of rows) {
    sheet.addRow(Object.fromEntries(columns.map((col) => [col.key, value(col, row[col.key])])));
  }
  if (totals) {
    const totalRow = sheet.addRow(
      Object.fromEntries(columns.map((col) => [col.key, value(col, totals[col.key])])),
    );
    totalRow.getCell(1).value = 'Total';
    totalRow.font = { bold: true };
    totalRow.eachCell({ includeEmpty: true }, (cell) => {
      cell.border = { top: BORDER };
    });
  }

  columns.forEach((col, index) => {
    const column = sheet.getColumn(index + 1);
    if (col.type === 'money') column.numFmt = money.format;
    if (col.type === 'int') column.numFmt = '#,##0';
    if (col.type === 'percent') column.numFmt = '0.0%';
    if (col.type === 'date') column.numFmt = 'yyyy-mm-dd';
    if (col.type === 'month') column.numFmt = 'mmm yyyy';
    if (['money', 'int', 'percent'].includes(col.type)) column.alignment = { horizontal: 'right' };
  });

  const header = sheet.getRow(1);
  header.font = { bold: true };
  header.eachCell((cell) => {
    cell.fill = HEADER_FILL;
    cell.border = { bottom: BORDER };
  });
  sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: columns.length } };
  return sheet;
}

function addAbout(workbook, lines) {
  const sheet = workbook.addWorksheet('About');
  sheet.columns = [
    { header: 'Item', key: 'item', width: 22 },
    { header: 'Value', key: 'value', width: 90 },
  ];
  sheet.getRow(1).font = { bold: true };
  for (const [item, value] of lines) sheet.addRow({ item, value });
  sheet.getColumn(2).alignment = { wrapText: true, vertical: 'top' };
}

async function newWorkbook() {
  const settings = await getSettings();
  const workbook = new ExcelJS.Workbook();
  workbook.creator = settings.shopName;
  workbook.created = new Date();
  return { workbook, settings, money: currencyFormat(settings.currency) };
}

const DEFINITIONS = [
  ['Gross sales', 'List price × quantity, before discounts.'],
  ['Discounts', 'Item and sale discounts given.'],
  ['Returns', 'Revenue given back for returned items (without tax), on the day of the return.'],
  ['Net sales', 'Gross sales − discounts − returns. Tax is not revenue.'],
  ['Cost', 'Cost of goods sold − cost of goods returned, at the cost recorded when sold.'],
  ['Profit', 'Net sales − cost.'],
  ['Margin', 'Profit ÷ net sales.'],
];

export async function salesReportWorkbook(report) {
  const { workbook, settings, money } = await newWorkbook();
  const byMonth = report.unit === 'month';
  addTable(
    workbook,
    byMonth ? 'Sales by month' : 'Sales by day',
    [
      {
        header: byMonth ? 'Month' : 'Date',
        key: 'period',
        width: 14,
        type: byMonth ? 'month' : 'date',
      },
      { header: 'Sales', key: 'sales', width: 9, type: 'int' },
      { header: 'Items', key: 'items', width: 9, type: 'int' },
      { header: 'Gross sales', key: 'gross', width: 15, type: 'money' },
      { header: 'Discounts', key: 'discounts', width: 13, type: 'money' },
      { header: 'Returns', key: 'returns', width: 13, type: 'money' },
      { header: 'Net sales', key: 'netSales', width: 15, type: 'money' },
      { header: 'Cost', key: 'cost', width: 14, type: 'money' },
      { header: 'Profit', key: 'profit', width: 14, type: 'money' },
      { header: 'Margin', key: 'margin', width: 10, type: 'percent' },
    ],
    report.rows,
    report.totals,
    money,
  );
  addAbout(workbook, [
    ['Shop', settings.shopName],
    ['Report', byMonth ? 'Sales by month' : 'Sales by day'],
    ['Period', `${report.from} to ${report.to}`],
    ['Time zone', report.tz],
    ['Currency', settings.currency],
    ['Generated', new Date().toISOString()],
    ...DEFINITIONS,
  ]);
  return Buffer.from(await workbook.xlsx.writeBuffer());
}

export async function productReportWorkbook(report) {
  const { workbook, settings, money } = await newWorkbook();
  addTable(
    workbook,
    'Products',
    [
      { header: 'Product', key: 'name', width: 40, type: 'text' },
      { header: 'SKU', key: 'sku', width: 16, type: 'text' },
      { header: 'Category', key: 'category', width: 18, type: 'text' },
      { header: 'Sold', key: 'sold', width: 9, type: 'int' },
      { header: 'Returned', key: 'returned', width: 10, type: 'int' },
      { header: 'Net quantity', key: 'quantity', width: 13, type: 'int' },
      { header: 'Net sales', key: 'netSales', width: 15, type: 'money' },
      { header: 'Cost', key: 'cost', width: 14, type: 'money' },
      { header: 'Profit', key: 'profit', width: 14, type: 'money' },
      { header: 'Margin', key: 'margin', width: 10, type: 'percent' },
      { header: 'Share of sales', key: 'share', width: 14, type: 'percent' },
      { header: 'In stock', key: 'stock', width: 10, type: 'int' },
    ],
    report.rows,
    { ...report.totals, share: report.rows.length ? 100 : 0, stock: null },
    money,
  );
  addAbout(workbook, [
    ['Shop', settings.shopName],
    ['Report', 'Product performance'],
    ['Period', `${report.from} to ${report.to}`],
    ['Time zone', report.tz],
    ['Currency', settings.currency],
    ['Generated', new Date().toISOString()],
    ['Sold / Returned', 'Units sold in the period / units returned in the period.'],
    ...DEFINITIONS.slice(3),
    ['Share of sales', 'This product’s net sales ÷ all net sales in the period.'],
  ]);
  return Buffer.from(await workbook.xlsx.writeBuffer());
}
