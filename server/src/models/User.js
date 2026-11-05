import mongoose from 'mongoose';
import { ROLE_VALUES } from '@tillbook/shared/constants';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ROLE_VALUES, required: true },
    active: { type: Boolean, default: true },
    // Demo accounts are shared by every visitor: they can't be edited or change password.
    isDemo: { type: Boolean, default: false },
    lastLoginAt: { type: Date, default: null },
  },
  { timestamps: true },
);

userSchema.index({ name: 'text', email: 'text' });

export const User = mongoose.model('User', userSchema);
