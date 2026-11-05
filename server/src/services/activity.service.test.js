import mongoose from 'mongoose';
import { describe, expect, it } from 'vitest';
import { diffChanges, hasChanges } from './activity.service.js';

describe('diffChanges', () => {
  it('records everything on create and delete, minus secrets and timestamps', () => {
    const doc = { _id: 'x', name: 'Cable', passwordHash: 'h', createdAt: new Date(), price: 100 };
    expect(diffChanges(null, doc)).toEqual({ before: null, after: { name: 'Cable', price: 100 } });
    expect(diffChanges(doc, null)).toEqual({ before: { name: 'Cable', price: 100 }, after: null });
  });

  it('records only changed fields on update', () => {
    const before = { name: 'Cable', price: 100, active: true };
    const after = { name: 'Cable', price: 120, active: true };
    expect(diffChanges(before, after)).toEqual({ before: { price: 100 }, after: { price: 120 } });
  });

  it('compares dates, ids and nested values by value', () => {
    const id = new mongoose.Types.ObjectId();
    const before = { at: new Date('2026-01-01'), category: id, tags: ['a'] };
    const after = {
      at: new Date('2026-01-01'),
      category: new mongoose.Types.ObjectId(String(id)),
      tags: ['a', 'b'],
    };
    expect(diffChanges(before, after)).toEqual({
      before: { tags: ['a'] },
      after: { tags: ['a', 'b'] },
    });
  });

  it('treats added and removed fields as changes', () => {
    expect(diffChanges({ a: 1 }, { b: 2 })).toEqual({
      before: { a: 1, b: null },
      after: { a: null, b: 2 },
    });
  });

  it('honours extra omitted fields', () => {
    expect(hasChanges(diffChanges({ stock: 1 }, { stock: 2 }, { omit: ['stock'] }))).toBe(false);
  });
});
