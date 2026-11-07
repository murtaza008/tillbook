import path from 'node:path';
import { fileURLToPath } from 'node:url';
import PDFDocument from 'pdfkit';
import { PAYMENT_METHOD_LABELS } from '@tillbook/shared/constants';
import { formatMoney } from '@tillbook/shared/money';
import { notFound } from '#src/lib/errors.js';
import { Customer } from '#src/models/Customer.js';
import { Sale } from '#src/models/Sale.js';
import { serializeSale } from '#src/serializers/sale.js';
import { getSettings } from './settings.service.js';

const FONTS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../assets/fonts');

const COLOR = {
  text: '#1C1917',
  secondary: '#57534E',
  muted: '#78716C',
  border: '#E7E5E4',
  subtle: '#F5F5F4',
  accent: '#1D5C4A',
};

/** A valid IANA time zone, or null. Invoices show the time where the reader is. */
export function safeTimeZone(tz) {
  if (!tz) return null;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return tz;
  } catch {
    return null;
  }
}

/** PNG/JPEG data URL → Buffer (the only image types PDFKit embeds). Anything else: null. */
function logoBuffer(logoUrl) {
  const match = /^data:image\/(png|jpe?g);base64,([A-Za-z0-9+/=]+)$/.exec(logoUrl ?? '');
  return match ? Buffer.from(match[2], 'base64') : null;
}

/**
 * Everything printed on the invoice, as plain strings. Built from the staff view of the
 * sale, so cost and profit can't end up on a document that goes to a customer.
 */
export function buildInvoiceModel(sale, settings, { customer = null, timeZone = null } = {}) {
  const money = (minor) => formatMoney(minor, { currency: settings.currency });
  const date = new Intl.DateTimeFormat('en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: safeTimeZone(timeZone) ?? 'UTC',
  }).format(new Date(sale.createdAt));

  const totals = [['Subtotal', money(sale.subtotal)]];
  if (sale.lineDiscountTotal > 0) totals.push(['Item discounts', money(-sale.lineDiscountTotal)]);
  if (sale.cartDiscountAmount > 0) {
    const label =
      sale.cartDiscount?.type === 'percent' ? `Discount (${sale.cartDiscount.value}%)` : 'Discount';
    totals.push([label, money(-sale.cartDiscountAmount)]);
  }
  if (sale.taxTotal > 0) totals.push([`Tax (${sale.taxRate}%)`, money(sale.taxTotal)]);

  const payment = PAYMENT_METHOD_LABELS[sale.paymentMethod];
  const paid = [[`Paid by ${payment.toLowerCase()}`, money(sale.amountTendered)]];
  if (sale.paymentMethod === 'cash') paid.push(['Change', money(sale.change)]);

  return {
    shop: {
      name: settings.shopName,
      address: settings.address ?? '',
      phone: settings.phone ?? '',
    },
    invoiceNo: sale.invoiceNo,
    date,
    payment,
    cashier: sale.cashier.name,
    customer: customer
      ? { name: customer.name, phone: customer.phone ?? '', email: customer.email ?? '' }
      : null,
    lines: sale.lines.map((line) => ({
      name: line.name,
      sku: line.sku,
      quantity: String(line.quantity),
      unitPrice: money(line.unitPrice),
      discount: line.lineDiscount > 0 ? money(-line.lineDiscount) : '',
      amount: money(line.lineTotal),
    })),
    totals,
    total: money(sale.total),
    paid,
    footer: settings.receiptFooter ?? '',
  };
}

// Table columns: [key, title, width, align]
const COLUMNS = [
  ['name', 'Item', 235, 'left'],
  ['quantity', 'Qty', 45, 'right'],
  ['unitPrice', 'Unit price', 75, 'right'],
  ['discount', 'Discount', 70, 'right'],
  ['amount', 'Amount', 70, 'right'],
];

/** Render the invoice model as an A4 PDF. Resolves with the file as a Buffer. */
export function renderInvoicePdf(model, { logo = null } = {}) {
  const doc = new PDFDocument({
    size: 'A4',
    margins: { top: 56, bottom: 56, left: 50, right: 50 },
    bufferPages: true,
    info: { Title: `Invoice ${model.invoiceNo}`, Author: model.shop.name },
  });
  doc.registerFont('sans', path.join(FONTS, 'IBMPlexSans-Regular.woff'));
  doc.registerFont('sans-medium', path.join(FONTS, 'IBMPlexSans-Medium.woff'));
  doc.registerFont('sans-bold', path.join(FONTS, 'IBMPlexSans-SemiBold.woff'));
  doc.registerFont('mono', path.join(FONTS, 'IBMPlexMono-Regular.woff'));

  const chunks = [];
  doc.on('data', (chunk) => chunks.push(chunk));
  const done = new Promise((resolve, reject) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });

  const left = doc.page.margins.left;
  const width = doc.page.width - left - doc.page.margins.right;
  const right = left + width;
  const bottomLimit = () => doc.page.height - doc.page.margins.bottom - 40;
  const nums = { features: ['tnum'] };

  // Header: shop on the left, invoice details on the right.
  doc.rect(0, 0, doc.page.width, 4).fill(COLOR.accent);
  let y = doc.page.margins.top;
  let leftY = y;
  if (logo) {
    try {
      doc.image(logo, left, leftY, { fit: [140, 48] });
      leftY += 58;
    } catch {
      // A broken logo never blocks the invoice.
    }
  }
  doc.font('sans-bold').fontSize(16).fillColor(COLOR.text).text(model.shop.name, left, leftY, {
    width: 280,
  });
  leftY = doc.y + 4;
  doc.font('sans').fontSize(9.5).fillColor(COLOR.secondary);
  for (const line of [model.shop.address, model.shop.phone].filter(Boolean)) {
    doc.text(line, left, leftY, { width: 280, lineGap: 1 });
    leftY = doc.y + 1;
  }

  const metaX = right - 200;
  doc.font('sans-bold').fontSize(20).fillColor(COLOR.text).text('Invoice', metaX, y, {
    width: 200,
    align: 'right',
  });
  doc
    .font('mono')
    .fontSize(10.5)
    .fillColor(COLOR.text)
    .text(model.invoiceNo, metaX, doc.y + 2, {
      width: 200,
      align: 'right',
    });
  let rightY = doc.y + 10;
  for (const [label, value] of [
    ['Date', model.date],
    ['Payment', model.payment],
    ['Cashier', model.cashier],
  ]) {
    doc.font('sans').fontSize(9).fillColor(COLOR.muted).text(label, metaX, rightY, { width: 70 });
    doc
      .font('sans')
      .fontSize(9.5)
      .fillColor(COLOR.text)
      .text(value, metaX + 70, rightY, { width: 130, align: 'right' });
    rightY = doc.y + 3;
  }

  // Billed to.
  y = Math.max(leftY, rightY) + 24;
  doc
    .font('sans-medium')
    .fontSize(8.5)
    .fillColor(COLOR.muted)
    .text('BILLED TO', left, y, { characterSpacing: 0.6 });
  y = doc.y + 4;
  doc
    .font('sans-medium')
    .fontSize(11)
    .fillColor(COLOR.text)
    .text(model.customer?.name ?? 'Walk-in customer', left, y);
  y = doc.y + 1;
  if (model.customer) {
    doc.font('sans').fontSize(9.5).fillColor(COLOR.secondary);
    for (const line of [model.customer.phone, model.customer.email].filter(Boolean)) {
      doc.text(line, left, y);
      y = doc.y + 1;
    }
  }

  // Line table.
  const drawHeader = (top) => {
    doc.rect(left, top, width, 22).fill(COLOR.subtle);
    let x = left;
    doc.font('sans-medium').fontSize(8.5).fillColor(COLOR.secondary);
    for (const [, title, w, align] of COLUMNS) {
      doc.text(title, x + 8, top + 7, { width: w - 16, align });
      x += w;
    }
    return top + 22;
  };

  y = drawHeader(y + 22);
  for (const line of model.lines) {
    doc.font('sans').fontSize(10);
    const nameHeight = doc.heightOfString(line.name, { width: COLUMNS[0][2] - 16 });
    const rowHeight = nameHeight + 13 + 16;
    if (y + rowHeight > bottomLimit()) {
      doc.addPage();
      y = drawHeader(doc.page.margins.top);
    }
    let x = left;
    for (const [key, , w, align] of COLUMNS) {
      if (key === 'name') {
        doc
          .font('sans')
          .fontSize(10)
          .fillColor(COLOR.text)
          .text(line.name, x + 8, y + 8, { width: w - 16 });
        doc
          .font('mono')
          .fontSize(8)
          .fillColor(COLOR.muted)
          .text(line.sku, x + 8, y + 9 + nameHeight, { width: w - 16 });
      } else {
        doc
          .font('sans')
          .fontSize(10)
          .fillColor(line[key] ? COLOR.text : COLOR.muted)
          .text(line[key] || '—', x + 8, y + 8, { width: w - 16, align, ...nums });
      }
      x += w;
    }
    y += rowHeight;
    doc.moveTo(left, y).lineTo(right, y).lineWidth(0.75).strokeColor(COLOR.border).stroke();
  }

  // Totals, right-aligned under the table.
  const totalsHeight = (model.totals.length + model.paid.length) * 17 + 50;
  if (y + 18 + totalsHeight > bottomLimit()) {
    doc.addPage();
    y = doc.page.margins.top;
  } else {
    y += 18;
  }
  // Aligned with the table’s Amount column (cells have 8pt padding).
  const totalsRight = right - 8;
  const tx = totalsRight - 240;
  const row = (label, value, { font = 'sans', size = 10, color = COLOR.secondary } = {}) => {
    doc.font(font).fontSize(size).fillColor(color).text(label, tx, y, { width: 130 });
    doc
      .font(font)
      .fontSize(size)
      .fillColor(COLOR.text)
      .text(value, tx + 130, y, { width: 110, align: 'right', ...nums });
    y = doc.y + 5;
  };
  for (const [label, value] of model.totals) row(label, value);
  y += 2;
  doc.moveTo(tx, y).lineTo(totalsRight, y).lineWidth(0.75).strokeColor(COLOR.border).stroke();
  y += 8;
  row('Total', model.total, { font: 'sans-bold', size: 12.5, color: COLOR.text });
  y += 4;
  for (const [label, value] of model.paid) row(label, value);

  // Footer on every page: thank-you text, invoice number, page numbers.
  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i += 1) {
    doc.switchToPage(i);
    const footY = doc.page.height - doc.page.margins.bottom - 10;
    // Writing inside the bottom margin would otherwise start a new page.
    doc.page.margins.bottom = 0;
    doc
      .moveTo(left, footY - 12)
      .lineTo(right, footY - 12)
      .lineWidth(0.75)
      .strokeColor(COLOR.border)
      .stroke();
    if (model.footer && i === range.start + range.count - 1) {
      doc
        .font('sans')
        .fontSize(9)
        .fillColor(COLOR.secondary)
        .text(model.footer, left, footY - 34, { width, align: 'center' });
    }
    doc
      .font('mono')
      .fontSize(8)
      .fillColor(COLOR.muted)
      .text(model.invoiceNo, left, footY, {
        width: width / 2,
      });
    doc
      .font('sans')
      .fontSize(8)
      .fillColor(COLOR.muted)
      .text(`Page ${i - range.start + 1} of ${range.count}`, left + width / 2, footY, {
        width: width / 2,
        align: 'right',
      });
  }

  doc.end();
  return done;
}

/** The PDF for one sale: { filename, buffer }. */
export async function invoicePdf(saleId, { timeZone } = {}) {
  const sale = await Sale.findById(saleId).lean();
  if (!sale) throw notFound('Sale not found.');
  const [settings, customer] = [
    await getSettings(),
    sale.customer ? await Customer.findById(sale.customer).select('name phone email').lean() : null,
  ];
  const model = buildInvoiceModel(serializeSale(sale, 'staff'), settings, { customer, timeZone });
  const buffer = await renderInvoicePdf(model, { logo: logoBuffer(settings.logoUrl) });
  return { filename: `${sale.invoiceNo}.pdf`, buffer };
}
