/**
 * Write a sample invoice PDF without a database, to check the layout:
 *   node scripts/sample-invoice.js out.pdf [lineCount]
 */
import fs from 'node:fs';
import { buildInvoiceModel, renderInvoicePdf } from '../src/services/invoice.service.js';

const [, , out = 'sample-invoice.pdf', count = '6'] = process.argv;

const items = [
  ['USB-C to USB-C cable 1m', 'CBL-USBC-1M', 899],
  ['65W GaN wall charger with foldable plug and two USB-C ports', 'CHG-GAN-65', 4499],
  ['Wireless earbuds ANC', 'EAR-ANC-01', 7999],
  ['Tempered glass, iPhone 15', 'SCR-I15', 1250],
  ['Power bank 10,000 mAh', 'PB-10K', 2999],
  ['microSD 128 GB A2', 'MEM-128', 1899],
];

const lines = Array.from({ length: Number(count) }, (_, i) => {
  const [name, sku, unitPrice] = items[i % items.length];
  const quantity = 1 + (i % 3);
  const lineDiscount = i === 1 ? 450 : 0;
  return {
    name,
    sku,
    quantity,
    unitPrice,
    lineDiscount,
    lineTotal: unitPrice * quantity - lineDiscount,
  };
});
const subtotal = lines.reduce((s, l) => s + l.unitPrice * l.quantity, 0);
const lineDiscountTotal = lines.reduce((s, l) => s + l.lineDiscount, 0);
const cartDiscountAmount = Math.round((subtotal - lineDiscountTotal) * 0.1);
const total = subtotal - lineDiscountTotal - cartDiscountAmount;

const sale = {
  invoiceNo: 'INV-000124',
  createdAt: new Date().toISOString(),
  lines,
  subtotal,
  lineDiscountTotal,
  cartDiscount: { type: 'percent', value: 10 },
  cartDiscountAmount,
  taxTotal: 0,
  total,
  paymentMethod: 'cash',
  amountTendered: Math.ceil(total / 1000) * 1000,
  change: Math.ceil(total / 1000) * 1000 - total,
  cashier: { name: 'Daniel Reyes' },
};
const settings = {
  shopName: 'Northside Electronics',
  address: '214 Market Street, Springfield, IL 62701',
  phone: '(217) 555-0142',
  currency: 'USD',
  receiptFooter: 'Thank you for shopping with us. Returns within 14 days with this invoice.',
};

const model = buildInvoiceModel(sale, settings, {
  customer: { name: 'Priya Natarajan', phone: '+1 555 0142', email: 'priya@example.com' },
  timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
});
fs.writeFileSync(out, await renderInvoicePdf(model));
console.log(`Wrote ${out}`);
