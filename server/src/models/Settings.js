import mongoose from 'mongoose';

export const SETTINGS_ID = 'shop';

/** Shop settings: a single document. Editing them in the app arrives in phase 10. */
const settingsSchema = new mongoose.Schema(
  {
    _id: { type: String, default: SETTINGS_ID },
    shopName: { type: String, default: 'Northside Electronics' },
    address: { type: String, default: '' },
    phone: { type: String, default: '' },
    logoUrl: { type: String, default: '' },
    currency: { type: String, default: 'USD' },
    // Percentage added on top of the discounted total; 0 = no tax.
    taxRate: { type: Number, default: 0 },
    receiptFooter: { type: String, default: 'Thank you for shopping with us.' },
    defaultReorderLevel: { type: Number, default: 5 },
  },
  { timestamps: true },
);

export const Settings = mongoose.model('Settings', settingsSchema);
