import { z } from 'zod';
import { PAYMENT_METHOD_VALUES } from '../constants.js';
import { moneyField, objectIdField } from './catalog.js';

export const discountSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('amount'),
    value: moneyField,
  }),
  z.object({
    type: z.literal('percent'),
    value: z
      .number({ error: 'Enter a percentage' })
      .gt(0, 'Enter more than 0%')
      .max(100, 'Can’t be more than 100%')
      .multipleOf(0.01, 'Use at most 2 decimals'),
  }),
]);

export const saleLineSchema = z.object({
  product: objectIdField,
  quantity: z
    .number({ error: 'Enter a quantity' })
    .int('Use a whole number')
    .min(1, 'At least 1')
    .max(10_000, 'That is too many'),
  discount: discountSchema.nullable().optional(),
});

/**
 * What the POS sends. Prices and totals are never taken from the client: the server
 * recomputes them. `expectedTotal` is the total the cashier saw; if the server's total
 * differs (a price changed meanwhile) the sale is refused so nobody is charged a surprise.
 * `clientId` makes the request safe to retry: the same id never creates two sales.
 */
export const saleCreateSchema = z
  .object({
    clientId: z.uuid('Invalid request id').optional(),
    lines: z.array(saleLineSchema).min(1, 'The cart is empty').max(200, 'Too many lines'),
    cartDiscount: discountSchema.nullable().optional(),
    paymentMethod: z.enum(PAYMENT_METHOD_VALUES, { error: 'Choose a payment method' }),
    amountTendered: moneyField.nullable().optional(),
    customer: objectIdField.nullable().optional(),
    expectedTotal: moneyField.optional(),
    note: z.string().trim().max(300, 'Use at most 300 characters').optional(),
  })
  .superRefine((value, ctx) => {
    const seen = new Set();
    value.lines.forEach((line, index) => {
      if (seen.has(line.product)) {
        ctx.addIssue({
          code: 'custom',
          path: ['lines', index, 'product'],
          message: 'This product is already in the cart',
        });
      }
      seen.add(line.product);
    });
    if (value.paymentMethod === 'cash' && value.amountTendered == null) {
      ctx.addIssue({
        code: 'custom',
        path: ['amountTendered'],
        message: 'Enter the amount received',
      });
    }
  });
