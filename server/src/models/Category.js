import mongoose from 'mongoose';

const categorySchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    // Lower-cased copy so "Cables" and "cables" can't both exist.
    nameKey: { type: String, required: true, unique: true },
  },
  { timestamps: true },
);

categorySchema.pre('validate', function setKey() {
  if (this.name) this.nameKey = this.name.trim().toLowerCase();
});

export const Category = mongoose.model('Category', categorySchema);
