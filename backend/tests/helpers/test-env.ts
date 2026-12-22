import 'dotenv/config';
import { resolveTestDatabaseUrl } from '../../scripts/test-db';

export const TEST_WEBHOOK_SECRET = 'whsec_test_keystone_integration_secret';

/** Points the process at the isolated test database and test-safe settings. Idempotent. */
export function applyTestEnv(): void {
  if (process.env.__KEYSTONE_TEST_ENV) return;
  process.env.DATABASE_URL_ORIGINAL = process.env.DATABASE_URL;
  const testUrl = resolveTestDatabaseUrl();
  Object.assign(process.env, {
    __KEYSTONE_TEST_ENV: '1',
    NODE_ENV: 'test',
    DATABASE_URL: testUrl,
    DIRECT_URL: testUrl,
    JOBS_ENABLED: 'false',
    FRONTEND_URL: 'http://localhost:5173',
    STRIPE_SECRET_KEY: 'sk_test_keystone_dummy_key_not_used_for_network',
    STRIPE_WEBHOOK_SECRET: TEST_WEBHOOK_SECRET,
    STRIPE_PRICE_STARTER_MONTHLY: 'price_test_starter_month',
    STRIPE_PRICE_PROFESSIONAL_MONTHLY: 'price_test_pro_month',
    // Blank (= unset) the rest so a developer's real backend/.env price IDs never leak into tests.
    STRIPE_PRICE_STARTER_YEARLY: '',
    STRIPE_PRICE_PROFESSIONAL_YEARLY: '',
    STRIPE_PRICE_ENTERPRISE_MONTHLY: '',
    STRIPE_PRICE_ENTERPRISE_YEARLY: '',
  });
}
