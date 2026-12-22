import { type Prisma, PrismaClient } from '@prisma/client';
import { env } from './env';
import { logger } from './logger';

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

function createClient(): PrismaClient {
  const client = new PrismaClient({
    datasourceUrl: env.DATABASE_URL,
    log: [
      { emit: 'event', level: 'warn' },
      { emit: 'event', level: 'error' },
    ],
  });
  client.$on('warn', (e: Prisma.LogEvent) => logger.warn({ target: e.target }, e.message));
  client.$on('error', (e: Prisma.LogEvent) => logger.error({ target: e.target }, e.message));
  return client;
}

/**
 * Single PrismaClient per process. The Neon pooled URL (PgBouncer) is used at runtime,
 * so Prisma's own pool stays small and connections are multiplexed by Neon.
 */
export const prisma: PrismaClient = globalForPrisma.prisma ?? createClient();

if (env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma;

/** Either the root client or an interactive-transaction client. Repositories accept both. */
export type DbClient = PrismaClient | Prisma.TransactionClient;
