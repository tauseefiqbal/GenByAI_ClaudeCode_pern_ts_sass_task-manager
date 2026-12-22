import { applyTestEnv } from './test-env';
import { prepareTestDatabase } from '../../scripts/test-db';

/**
 * Prepares the isolated test database once per run: create if missing, migrate, reset data,
 * sync reference data. Guarded so it can only ever touch a database whose name contains "test".
 */
export default async function globalSetup() {
  applyTestEnv();
  await prepareTestDatabase();
  const { PrismaClient } = await import('@prisma/client');
  const prisma = new PrismaClient({ datasourceUrl: process.env.DATABASE_URL });
  try {
    const db =
      (await prisma.$queryRaw<{ db: string }[]>`SELECT current_database() AS db`)[0]?.db ?? '';
    if (!/test/i.test(db)) throw new Error(`Refusing to reset non-test database "${db}"`);
    // Reset transactional data only; reference tables (roles, permissions, plans) are re-synced below.
    await prisma.$executeRawUnsafe(`TRUNCATE TABLE
      "audit_logs", "notifications", "payments", "webhook_events", "projects", "invitations",
      "organization_members", "subscriptions", "user_preferences", "refresh_tokens", "sessions",
      "verification_tokens", "organizations", "users" CASCADE`);
    await prisma.rolePermission.deleteMany();
    await prisma.role.deleteMany();
    const { syncReferenceData } = await import('../../src/modules/system/reference-data');
    await syncReferenceData(prisma);
  } finally {
    await prisma.$disconnect();
  }
}
