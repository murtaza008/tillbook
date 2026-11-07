import { z } from 'zod';

const phone = z
  .string()
  .trim()
  .max(24, 'Use at most 24 characters')
  .refine((v) => v === '' || /^\+?[\d\s().-]{6,24}$/.test(v), 'Enter a valid phone number');

const email = z
  .string()
  .trim()
  .toLowerCase()
  .max(120, 'Use at most 120 characters')
  .refine((v) => v === '' || z.email().safeParse(v).success, 'Enter a valid email');

// No defaults on the shared fields (see the note in catalog.js about .partial()).
const customerFields = {
  name: z
    .string()
    .trim()
    .min(2, 'Enter at least 2 characters')
    .max(80, 'Use at most 80 characters'),
  phone,
  email,
  notes: z.string().trim().max(500, 'Use at most 500 characters'),
};

export const customerSchema = z.object({
  ...customerFields,
  phone: phone.default(''),
  email: email.default(''),
  notes: customerFields.notes.default(''),
});

export const customerUpdateSchema = z.object(customerFields).partial();
