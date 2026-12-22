import { describe, expect, it } from 'vitest';
import { changePasswordSchema, registerSchema, resetPasswordSchema } from '../schemas';

describe('auth form schemas', () => {
  it('enforces the password policy on registration', () => {
    const base = { firstName: 'A', lastName: 'B', email: 'a@b.co' };
    expect(registerSchema.safeParse({ ...base, password: 'short1' }).success).toBe(false);
    expect(registerSchema.safeParse({ ...base, password: 'onlyletters' }).success).toBe(false);
    expect(registerSchema.safeParse({ ...base, password: '1234567890' }).success).toBe(false);
    expect(registerSchema.safeParse({ ...base, password: 'Valid-Pass-1' }).success).toBe(true);
  });

  it('requires matching confirmation and a new password', () => {
    expect(
      resetPasswordSchema.safeParse({ password: 'Valid-Pass-1', confirmPassword: 'Other-Pass-1' })
        .success,
    ).toBe(false);
    const same = changePasswordSchema.safeParse({
      currentPassword: 'Valid-Pass-1',
      newPassword: 'Valid-Pass-1',
      confirmPassword: 'Valid-Pass-1',
    });
    expect(same.success).toBe(false);
  });
});
