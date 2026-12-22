/**
 * Safety + provisioning helpers for the isolated integration-test database.
 * Tests NEVER run against DATABASE_URL: TEST_DATABASE_URL must differ and its db name must contain "test".
 */
import 'dotenv/config';
import { execSync } from 'node:child_process';
import { PrismaClient } from '@prisma/client';

export function resolveTestDatabaseUrl(): string {
  const testUrl = process.env.TEST_DATABASE_URL;
  if (!testUrl)
    throw new Error('TEST_DATABASE_URL is not set — refusing to run integration tests.');
  const dbName = new URL(testUrl).pathname.replace(/^\//, '');
  const prodUrl = process.env.DATABASE_URL_ORIGINAL ?? process.env.DATABASE_URL;
  const sameAsRuntime =
    prodUrl &&
    new URL(prodUrl).pathname === new URL(testUrl).pathname &&
    new URL(prodUrl).hostname.replace('-pooler', '') ===
      new URL(testUrl).hostname.replace('-pooler', '');
  if (sameAsRuntime)
    throw new Error('TEST_DATABASE_URL points at the application database — refusing to run.');
  if (!/test/i.test(dbName))
    throw new Error(`Test database name "${dbName}" must contain "test" — refusing to run.`);
  if (!/^[A-Za-z0-9_]+$/.test(dbName)) throw new Error('Unsupported test database name');
  return testUrl;
}

/** Creates the test database if missing (non-destructive) and applies all migrations to it. */
export async function prepareTestDatabase(): Promise<string> {
  const testUrl = resolveTestDatabaseUrl();
  const url = new URL(testUrl);
  const dbName = url.pathname.slice(1);
  const adminUrl = new URL(testUrl);
  adminUrl.pathname = '/postgres';
  const admin = new PrismaClient({ datasourceUrl: adminUrl.toString() });
  try {
    const rows = await admin.$queryRaw<
      { exists: boolean }[]
    >`SELECT EXISTS (SELECT 1 FROM pg_database WHERE datname = ${dbName}) AS "exists"`;
    if (!rows[0]?.exists) await admin.$executeRawUnsafe(`CREATE DATABASE "${dbName}"`);
  } finally {
    await admin.$disconnect();
  }
  execSync('npx prisma migrate deploy', {
    stdio: 'pipe',
    env: { ...process.env, DATABASE_URL: testUrl, DIRECT_URL: testUrl },
  });
  return testUrl;
}
