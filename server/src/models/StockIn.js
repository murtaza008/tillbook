import mongoose from 'mongoose';

const lineSchema = new mongoose.Schema(
  {
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
    // Snapshot so the receipt reads right even if the product is renamed or deleted.
    name: { type: String, required: true },
    sku: { type: String, required: true },
    quantity: { type: Number, required: true },
    unitCost: { type: Number, required: true },
    lineTotal: { type: Number, required: true },
  },
  { _id: false },
);

/** Goods received from a supplier. */
const stockInSchema = new mongoose.Schema(
  {
    number: { type: String, required: true, unique: true },
    supplier: { type: String, required: true, trim: true },
    reference: { type: String, default: '', trim: true },
    note: { type: String, default: '' },
    lines: { type: [lineSchema], required: true },
    totalQuantity: { type: Number, required: true },
    totalCost: { type: Number, required: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    userName: { type: String, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

stockInSchema.index({ createdAt: -1 });

export const StockIn = mongoose.model('StockIn', stockInSchema);
