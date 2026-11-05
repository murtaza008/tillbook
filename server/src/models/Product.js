import mongoose from 'mongoose';

const int = {
  type: Number,
  validate: { validator: Number.isInteger, message: '{PATH} must be an integer' },
};

const productSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    sku: { type: String, required: true, uppercase: true, trim: true },
    // '' would collide in the unique index, so "no barcode" is always null.
    barcode: { type: String, default: null, trim: true, set: (v) => (v === '' ? null : v) },
    category: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', required: true },
    brand: { type: String, default: '', trim: true },
    // Money in minor units (cents).
    buyingPrice: { ...int, required: true, min: 0 },
    sellingPrice: { ...int, required: true, min: 0 },
    // Cached balance of the stock ledger. Only stock services change it, inside the same
    // transaction as the StockMovement that explains the change.
    stock: { ...int, default: 0 },
    reorderLevel: { ...int, default: 5, min: 0 },
    active: { type: Boolean, default: true },
    imageUrl: { type: String, default: '' },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

productSchema.index({ sku: 1 }, { unique: true });
// Unique only when a barcode is set; many products can have none.
productSchema.index(
  { barcode: 1 },
  { unique: true, partialFilterExpression: { barcode: { $type: 'string' } } },
);
productSchema.index({ name: 'text', sku: 'text', barcode: 'text', brand: 'text' });
productSchema.index({ deletedAt: 1, category: 1, name: 1 });

export const Product = mongoose.model('Product', productSchema);
