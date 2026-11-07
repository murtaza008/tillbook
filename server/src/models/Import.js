import mongoose from 'mongoose';

/** One spreadsheet import, so stock movements and the activity log can point back to it. */
const importSchema = new mongoose.Schema(
  {
    number: { type: String, required: true, unique: true },
    fileName: { type: String, default: '' },
    mode: { type: String, enum: ['create', 'upsert'], required: true },
    quantityMode: { type: String, enum: ['set', 'add'], required: true },
    rows: { type: Number, required: true },
    created: { type: Number, required: true },
    updated: { type: Number, required: true },
    skipped: { type: Number, required: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    userName: { type: String, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

importSchema.index({ createdAt: -1 });

export const Import = mongoose.model('Import', importSchema);
