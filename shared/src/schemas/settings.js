import { z } from 'zod';
import { CURRENCY_CODES } from '../constants.js';

/** Logos are stored inside Settings as a small PNG/JPEG data URL (no file storage needed). */
export const LOGO_MAX_LENGTH = 300_000;
const LOGO_PATTERN = /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/;

// Everything optional and no defaults: this is a PATCH (see the note in catalog.js).
export const settingsUpdateSchema = z
  .object({
    shopName: z
      .string()
      .trim()
      .min(2, 'Enter at least 2 characters')
      .max(60, 'Use at most 60 characters'),
    address: z.string().trim().max(200, 'Use at most 200 characters'),
    phone: z.string().trim().max(30, 'Use at most 30 characters'),
    logoUrl: z.union([
      z.literal(''),
      z
        .string()
        .max(LOGO_MAX_LENGTH, 'The logo is too large. Use an image under 200 KB.')
        .regex(LOGO_PATTERN, 'Use a PNG or JPEG image'),
    ]),
    currency: z.enum(CURRENCY_CODES, { error: 'Choose a currency from the list' }),
    taxRate: z
      .number({ error: 'Enter a percentage' })
      .min(0, 'Can’t be negative')
      .max(30, 'At most 30%')
      .multipleOf(0.01, 'Use at most 2 decimals'),
    receiptFooter: z.string().trim().max(300, 'Use at most 300 characters'),
    defaultReorderLevel: z
      .number({ error: 'Enter a number' })
      .int('Use a whole number')
      .min(0, 'Can’t be negative')
      .max(100_000, 'That is too high'),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, { message: 'Nothing to update' });
