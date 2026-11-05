import { z } from 'zod';
import { moneyField } from './catalog.js';

const productId = z.string().regex(/^[a-f\d]{24}$/i, 'Choose a product');

const quantity = z
  .number({ error: 'Enter a quantity' })
  .int('Use a whole number')
  .min(1, 'At least 1')
  .max(100_000, 'That is too many');

export const stockInLineSchema = z.object({
  product: productId,
  quantity,
  unitCost: moneyField,
});

export const stockInSchema = z
  .object({
    supplier: z
      .string()
      .trim()
      .min(2, 'Enter the supplier name')
      .max(80, 'Use at most 80 characters'),
    reference: z.string().trim().max(40, 'Use at most 40 characters').default(''),
    note: z.string().trim().max(500, 'Use at most 500 characters').default(''),
    updateBuyingPrice: z.boolean().default(true),
    lines: z.array(stockInLineSchema).min(1, 'Add at least one product').max(200, 'Too many lines'),
  })
  .superRefine((value, ctx) => {
    const seen = new Set();
    value.lines.forEach((line, index) => {
      if (seen.has(line.product)) {
        ctx.addIssue({
          code: 'custom',
          path: ['lines', index, 'product'],
          message: 'This product is already on the list',
        });
      }
      seen.add(line.product);
    });
  });

export const ADJUSTMENT_REASON_VALUES = ['damaged', 'lost', 'count_correction'];

/**
 * damaged / lost: how many to remove.
 * count_correction: the quantity actually on the shelf; the server works out the change
 * inside the transaction so a sale in the meantime can't make it wrong.
 */
export const adjustmentSchema = z.discriminatedUnion('reason', [
  z.object({
    product: productId,
    reason: z.enum(['damaged', 'lost']),
    quantity,
    note: z.string().trim().max(300, 'Use at most 300 characters').default(''),
  }),
  z.object({
    product: productId,
    reason: z.literal('count_correction'),
    countedQuantity: z
      .number({ error: 'Enter the counted quantity' })
      .int('Use a whole number')
      .min(0, 'Can’t be negative')
      .max(1_000_000, 'That is too many'),
    note: z.string().trim().max(300, 'Use at most 300 characters').default(''),
  }),
]);
