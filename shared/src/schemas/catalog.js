import { z } from 'zod';

export const objectIdField = z.string().regex(/^[a-f\d]{24}$/i, 'Choose a valid option');

/** Money in integer minor units (cents). Max $10,000,000.00. */
export const moneyField = z
  .number({ error: 'Enter an amount' })
  .int('Amount must be in whole cents')
  .min(0, 'Amount can’t be negative')
  .max(1_000_000_000, 'Amount is too large');

export const categorySchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Enter at least 2 characters')
    .max(40, 'Use at most 40 characters'),
});

export const SKU_PATTERN = /^[A-Z0-9][A-Z0-9._/-]{0,39}$/;

export const skuField = z
  .string()
  .trim()
  .min(1, 'Enter a SKU')
  .max(40, 'Use at most 40 characters')
  .transform((value) => value.toUpperCase().replace(/\s+/g, '-'))
  .pipe(z.string().regex(SKU_PATTERN, 'Use letters, numbers, dashes, dots or slashes'));

/** Empty string means "no barcode". */
export const barcodeField = z
  .string()
  .trim()
  .max(32, 'Use at most 32 characters')
  .refine((v) => v === '' || /^[A-Za-z0-9-]{4,32}$/.test(v), 'Use 4–32 letters or digits')
  .transform((v) => (v === '' ? null : v));

// No defaults here: in Zod 4 a default skips later transforms and survives .partial(),
// which would silently reset fields on a PATCH. Defaults are added only for create.
const productFields = {
  name: z
    .string()
    .trim()
    .min(2, 'Enter at least 2 characters')
    .max(120, 'Use at most 120 characters'),
  sku: skuField,
  // null/undefined/'' all mean "no barcode" and always pass through the transform.
  barcode: z.preprocess((v) => v ?? '', barcodeField),
  category: z.string().regex(/^[a-f\d]{24}$/i, 'Choose a category'),
  brand: z.string().trim().max(60, 'Use at most 60 characters'),
  buyingPrice: moneyField,
  sellingPrice: moneyField,
  reorderLevel: z
    .number({ error: 'Enter a number' })
    .int('Use a whole number')
    .min(0, 'Can’t be negative')
    .max(100_000, 'That is too high'),
  active: z.boolean(),
  imageUrl: z.union([z.url('Enter a valid URL'), z.literal('')]),
};

export const productSchema = z.object({
  ...productFields,
  // Left out → the shop's default reorder level from Settings.
  reorderLevel: productFields.reorderLevel.optional(),
  brand: productFields.brand.default(''),
  active: productFields.active.default(true),
  imageUrl: productFields.imageUrl.default(''),
});

export const productUpdateSchema = z
  .object(productFields)
  .partial()
  .refine((v) => Object.keys(v).length > 0, { message: 'Nothing to update' });

export const STOCK_STATUS = Object.freeze({ IN: 'in', LOW: 'low', OUT: 'out' });

/** in = above reorder level, low = 1..reorderLevel, out = 0 or less. */
export function stockStatus(stock, reorderLevel) {
  if (stock <= 0) return STOCK_STATUS.OUT;
  if (stock <= reorderLevel) return STOCK_STATUS.LOW;
  return STOCK_STATUS.IN;
}
