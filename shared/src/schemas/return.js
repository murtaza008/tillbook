import { z } from 'zod';
import { PAYMENT_METHOD_VALUES, RETURN_REASON_VALUES } from '../constants.js';
import { objectIdField } from './catalog.js';

export const returnLineSchema = z.object({
  product: objectIdField,
  quantity: z
    .number({ error: 'Enter a quantity' })
    .int('Use a whole number')
    .min(1, 'At least 1')
    .max(10_000, 'That is too many'),
});

/**
 * A return against one invoice. The server checks every quantity against what is still
 * returnable on that invoice and works out the refund itself.
 */
export const returnCreateSchema = z
  .object({
    clientId: z.uuid('Invalid request id').optional(),
    lines: z.array(returnLineSchema).min(1, 'Choose at least one item to return').max(200),
    reason: z.enum(RETURN_REASON_VALUES, { error: 'Choose a reason' }),
    note: z.string().trim().max(300, 'Use at most 300 characters').optional(),
    refundMethod: z.enum(PAYMENT_METHOD_VALUES, { error: 'Choose how the refund is paid' }),
  })
  .superRefine((value, ctx) => {
    const seen = new Set();
    value.lines.forEach((line, index) => {
      if (seen.has(line.product)) {
        ctx.addIssue({
          code: 'custom',
          path: ['lines', index, 'product'],
          message: 'This item is already on the return',
        });
      }
      seen.add(line.product);
    });
    if (value.reason === 'other' && !value.note) {
      ctx.addIssue({ code: 'custom', path: ['note'], message: 'Say why the items came back' });
    }
  });
