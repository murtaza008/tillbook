import { describe, expect, it } from 'vitest';
import { changePasswordSchema, loginSchema, userCreateSchema, userUpdateSchema } from './auth.js';

describe('auth schemas', () => {
  it('normalises email case and whitespace', () => {
    const parsed = loginSchema.parse({ email: '  Admin@Shop.COM ', password: 'x' });
    expect(parsed).toEqual({ email: 'admin@shop.com', password: 'x', remember: true });
  });

  it('rejects malformed emails with a readable message', () => {
    const result = loginSchema.safeParse({ email: 'nope', password: 'x' });
    expect(result.success).toBe(false);
    expect(result.error.issues[0].message).toBe('Enter a valid email address');
  });

  it('requires matching, different new password', () => {
    const mismatch = changePasswordSchema.safeParse({
      currentPassword: 'old-password',
      newPassword: 'new-password',
      confirmPassword: 'other-password',
    });
    expect(mismatch.error.issues[0].path).toEqual(['confirmPassword']);

    const same = changePasswordSchema.safeParse({
      currentPassword: 'same-password',
      newPassword: 'same-password',
      confirmPassword: 'same-password',
    });
    expect(same.error.issues[0].path).toEqual(['newPassword']);
  });

  it('validates new users', () => {
    const result = userCreateSchema.safeParse({
      name: 'S',
      email: 'staff@shop.com',
      role: 'manager',
      password: 'short',
    });
    const paths = result.error.issues.map((issue) => issue.path[0]);
    expect(paths).toEqual(expect.arrayContaining(['name', 'role', 'password']));
  });

  it('allows partial updates and an empty password meaning unchanged', () => {
    expect(userUpdateSchema.parse({ active: false })).toEqual({ active: false });
    expect(userUpdateSchema.parse({ password: '' })).toEqual({ password: '' });
    expect(userUpdateSchema.safeParse({}).success).toBe(false);
  });
});
