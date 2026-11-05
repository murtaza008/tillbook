import { z } from 'zod';
import { ROLE_VALUES } from '../constants.js';

export const emailField = z
  .string()
  .trim()
  .min(1, 'Enter an email address')
  .max(254, 'Email is too long')
  .pipe(z.email('Enter a valid email address'))
  .transform((value) => value.toLowerCase());

export const passwordField = z
  .string()
  .min(8, 'Use at least 8 characters')
  .max(128, 'Use at most 128 characters');

export const nameField = z
  .string()
  .trim()
  .min(2, 'Enter at least 2 characters')
  .max(80, 'Use at most 80 characters');

export const loginSchema = z.object({
  email: emailField,
  // Don't enforce length rules on login: just require something.
  password: z.string().min(1, 'Enter your password').max(128),
  remember: z.boolean().default(true),
});

export const demoLoginSchema = z.object({
  role: z.enum(ROLE_VALUES),
});

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Enter your current password'),
    newPassword: passwordField,
    confirmPassword: z.string(),
  })
  .refine((v) => v.newPassword === v.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match',
  })
  .refine((v) => v.newPassword !== v.currentPassword, {
    path: ['newPassword'],
    message: 'Choose a password different from the current one',
  });

export const userCreateSchema = z.object({
  name: nameField,
  email: emailField,
  role: z.enum(ROLE_VALUES),
  password: passwordField,
});

export const userUpdateSchema = z
  .object({
    name: nameField,
    email: emailField,
    role: z.enum(ROLE_VALUES),
    active: z.boolean(),
    // Optional reset by an admin; empty string means "leave unchanged".
    password: z.union([passwordField, z.literal('')]),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, { message: 'Nothing to update' });
