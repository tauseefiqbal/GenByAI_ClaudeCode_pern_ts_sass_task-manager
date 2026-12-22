import { describe, expect, it } from 'vitest';
import { loadEnv } from '@/config/env';

const base = {
  NODE_ENV: 'production',
  DATABASE_URL: 'postgresql://u:p@host/db',
  JWT_ACCESS_SECRET: 'a'.repeat(40),
  JWT_REFRESH_SECRET: 'b'.repeat(40),
  COOKIE_SECRET: 'c'.repeat(40),
  FRONTEND_URL: 'https://app.example.com, https://admin.example.com/',
};

describe('environment validation', () => {
  it('parses a valid configuration with defaults', () => {
    const env = loadEnv(base);
    expect(env.PORT).toBe(4000);
    expect(env.FRONTEND_URL).toEqual(['https://app.example.com', 'https://admin.example.com']);
    expect(env.JOBS_ENABLED).toBe(true);
  });

  it('fails fast with readable messages', () => {
    expect(() => loadEnv({ ...base, DATABASE_URL: undefined })).toThrow(/DATABASE_URL/);
    expect(() => loadEnv({ ...base, JWT_ACCESS_SECRET: 'short' })).toThrow(/at least 32/);
    expect(() =>
      loadEnv({ ...base, COOKIE_SECRET: `REPLACE_WITH_SECURE_SECRET_${'x'.repeat(20)}` }),
    ).toThrow(/replaced/);
    expect(() => loadEnv({ ...base, JWT_REFRESH_SECRET: base.JWT_ACCESS_SECRET })).toThrow(
      /must differ/,
    );
    expect(() => loadEnv({ ...base, STRIPE_SECRET_KEY: 'sk_test_x' })).toThrow(
      /STRIPE_WEBHOOK_SECRET/,
    );
  });
});
