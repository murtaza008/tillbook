import mongoose from 'mongoose';

const customerSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    phone: { type: String, default: '', trim: true },
    email: { type: String, default: '', trim: true, lowercase: true },
    notes: { type: String, default: '' },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

customerSchema.index({ deletedAt: 1, name: 1 });
customerSchema.index({ phone: 1 });
customerSchema.index({ email: 1 });

export const Customer = mongoose.model('Customer', customerSchema);
