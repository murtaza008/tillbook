import mongoose from 'mongoose';
import { STOCK_MOVEMENT_TYPE_VALUES } from '@tillbook/shared/constants';

/**
 * The stock ledger. Product.stock is only a cache of the sum of these rows; each row is
 * written in the same transaction as the stock change it explains. Rows are never edited.
 */
const stockMovementSchema = new mongoose.Schema(
  {
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
    type: { type: String, enum: STOCK_MOVEMENT_TYPE_VALUES, required: true },
    // Signed: + into stock, − out of stock.
    quantity: { type: Number, required: true },
    balanceAfter: { type: Number, required: true },
    // Source document: StockIn, Sale, Return, Import; null for adjustments.
    refType: { type: String, default: null },
    refId: { type: mongoose.Schema.Types.ObjectId, default: null },
    // Display label for the source ("SI-000012", "INV-000123").
    refLabel: { type: String, default: '' },
    // Cost per unit in minor units, when known. Admin-only in API responses.
    unitCost: { type: Number, default: null },
    reason: { type: String, default: null },
    note: { type: String, default: '' },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    userName: { type: String, default: '' },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

stockMovementSchema.index({ product: 1, createdAt: -1 });
stockMovementSchema.index({ createdAt: -1 });
stockMovementSchema.index({ type: 1, createdAt: -1 });
stockMovementSchema.index({ refType: 1, refId: 1 });

export const StockMovement = mongoose.model('StockMovement', stockMovementSchema);
