import mongoose from 'mongoose';

/** Atomic sequences for document numbers (invoices, stock receipts…). */
const counterSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  seq: { type: Number, default: 0 },
});

export const Counter = mongoose.model('Counter', counterSchema);

/**
 * Next number in a sequence, e.g. nextNumber('invoice', 'INV') → "INV-000124".
 * Inside a transaction the increment rolls back with it, so numbers are never skipped
 * by a failed sale and never reused.
 */
export async function nextNumber(name, prefix, { session, pad = 6 } = {}) {
  const counter = await Counter.findOneAndUpdate(
    { _id: name },
    { $inc: { seq: 1 } },
    { upsert: true, returnDocument: 'after', session },
  );
  return `${prefix}-${String(counter.seq).padStart(pad, '0')}`;
}
