import mongoose from 'mongoose';
import { PAYMENT_METHOD_VALUES, SALE_STATUS_VALUES } from '@tillbook/shared/constants';

const discountSchema = new mongoose.Schema(
  {
    type: { type: String, enum: ['amount', 'percent'], required: true },
    value: { type: Number, required: true },
  },
  { _id: false },
);

/**
 * One product on an invoice. Name, SKU, price and cost are snapshots taken at the moment of
 * sale: renaming a product or changing its prices later never rewrites a past invoice or
 * its profit. Each product appears once per sale, so returns refer to lines by product.
 */
const lineSchema = new mongoose.Schema(
  {
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
    name: { type: String, required: true },
    sku: { type: String, required: true },
    quantity: { type: Number, required: true, min: 1 },
    unitPrice: { type: Number, required: true },
    unitCost: { type: Number, required: true },
    discount: { type: discountSchema, default: null },
    lineDiscount: { type: Number, default: 0 },
    // unitPrice × quantity − lineDiscount
    lineTotal: { type: Number, required: true },
    // This line's part of the cart discount and of the tax (see shared/src/sale.js).
    cartDiscountShare: { type: Number, default: 0 },
    taxShare: { type: Number, default: 0 },
    // lineTotal − cartDiscountShare: the line's revenue before tax.
    netTotal: { type: Number, required: true },
    returnedQuantity: { type: Number, default: 0 },
  },
  { _id: false },
);

const saleSchema = new mongoose.Schema(
  {
    invoiceNo: { type: String, required: true },
    // Idempotency key from the till: retrying the same checkout never makes a second sale.
    clientId: { type: String, default: null },
    lines: { type: [lineSchema], required: true },
    subtotal: { type: Number, required: true },
    lineDiscountTotal: { type: Number, default: 0 },
    cartDiscount: { type: discountSchema, default: null },
    cartDiscountAmount: { type: Number, default: 0 },
    discountTotal: { type: Number, default: 0 },
    taxRate: { type: Number, default: 0 },
    taxTotal: { type: Number, default: 0 },
    total: { type: Number, required: true },
    // Sum of unitCost × quantity; admin-only in responses.
    costTotal: { type: Number, required: true },
    itemCount: { type: Number, required: true },
    paymentMethod: { type: String, enum: PAYMENT_METHOD_VALUES, required: true },
    amountTendered: { type: Number, required: true },
    change: { type: Number, default: 0 },
    customer: { type: mongoose.Schema.Types.ObjectId, ref: 'Customer', default: null },
    customerName: { type: String, default: '' },
    cashier: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    cashierName: { type: String, required: true },
    status: { type: String, enum: SALE_STATUS_VALUES, default: 'completed' },
    // Running totals of this sale’s returns (see shared/src/sale.js lineRefund).
    refundedTotal: { type: Number, default: 0 },
    refundedNet: { type: Number, default: 0 },
    returnedCost: { type: Number, default: 0 },
    note: { type: String, default: '' },
  },
  { timestamps: true },
);

saleSchema.index({ invoiceNo: 1 }, { unique: true });
saleSchema.index(
  { clientId: 1 },
  { unique: true, partialFilterExpression: { clientId: { $type: 'string' } } },
);
saleSchema.index({ createdAt: -1 });
saleSchema.index({ cashier: 1, createdAt: -1 });
saleSchema.index({ customer: 1, createdAt: -1 });
saleSchema.index({ status: 1, createdAt: -1 });
saleSchema.index({ paymentMethod: 1, createdAt: -1 });
saleSchema.index({ 'lines.product': 1, createdAt: -1 });

export const Sale = mongoose.model('Sale', saleSchema);
