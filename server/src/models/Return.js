import mongoose from 'mongoose';
import { PAYMENT_METHOD_VALUES, RETURN_REASON_VALUES } from '@tillbook/shared/constants';

const lineSchema = new mongoose.Schema(
  {
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
    name: { type: String, required: true },
    sku: { type: String, required: true },
    quantity: { type: Number, required: true, min: 1 },
    unitPrice: { type: Number, required: true },
    // Money back for this line (tax included), split into revenue and tax.
    refundAmount: { type: Number, required: true },
    netAmount: { type: Number, required: true },
    taxAmount: { type: Number, default: 0 },
    // Snapshot from the sale line; admin-only in responses.
    unitCost: { type: Number, required: true },
  },
  { _id: false },
);

/** Goods brought back against one invoice. Always linked to the sale they came from. */
const returnSchema = new mongoose.Schema(
  {
    number: { type: String, required: true },
    clientId: { type: String, default: null },
    sale: { type: mongoose.Schema.Types.ObjectId, ref: 'Sale', required: true },
    invoiceNo: { type: String, required: true },
    customer: { type: mongoose.Schema.Types.ObjectId, ref: 'Customer', default: null },
    customerName: { type: String, default: '' },
    lines: { type: [lineSchema], required: true },
    reason: { type: String, enum: RETURN_REASON_VALUES, required: true },
    note: { type: String, default: '' },
    refundMethod: { type: String, enum: PAYMENT_METHOD_VALUES, required: true },
    totalRefund: { type: Number, required: true },
    refundedNet: { type: Number, required: true },
    refundedTax: { type: Number, default: 0 },
    costTotal: { type: Number, required: true },
    itemCount: { type: Number, required: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    userName: { type: String, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

returnSchema.index({ number: 1 }, { unique: true });
returnSchema.index(
  { clientId: 1 },
  { unique: true, partialFilterExpression: { clientId: { $type: 'string' } } },
);
returnSchema.index({ sale: 1, createdAt: 1 });
returnSchema.index({ createdAt: -1 });

export const Return = mongoose.model('Return', returnSchema);
