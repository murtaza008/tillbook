import mongoose from 'mongoose';

/** One row per price change, so the product drawer can show how prices moved. */
const priceChangeSchema = new mongoose.Schema(
  {
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
    buyingPrice: { type: Number, required: true },
    sellingPrice: { type: Number, required: true },
    previousBuyingPrice: { type: Number, default: null },
    previousSellingPrice: { type: Number, default: null },
    // created | manual | stock_in | import
    source: { type: String, required: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    userName: { type: String, default: '' },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

priceChangeSchema.index({ product: 1, createdAt: -1 });

export const PriceChange = mongoose.model('PriceChange', priceChangeSchema);
