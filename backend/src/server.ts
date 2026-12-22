import { env } from '@/config/env';
import { logger } from '@/config/logger';
import { prisma } from '@/config/prisma';
import { jobQueue } from '@/jobs/queue';
import { startScheduler, stopScheduler } from '@/jobs/scheduler';
import { syncReferenceData } from '@/modules/system/reference-data';
import { createApp } from './app';

async function main() {
  await prisma.$connect();
  await syncReferenceData(prisma);

  const app = createApp();
  const server = app.listen(env.PORT, () => {
    logger.info(
      { port: env.PORT, env: env.NODE_ENV },
      `Keystone API listening on http://localhost:${env.PORT}/api/v1`,
    );
  });
  server.keepAliveTimeout = 65_000;
  server.headersTimeout = 66_000;

  if (env.JOBS_ENABLED) startScheduler();

  let shuttingDown = false;
  const shutdown = async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info({ signal }, 'Shutting down gracefully');
    stopScheduler();
    server.close(async () => {
      await jobQueue.drain();
      await prisma.$disconnect();
      logger.info('Shutdown complete');
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 15_000).unref();
  };
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('unhandledRejection', (reason) =>
    logger.error({ err: reason }, 'Unhandled promise rejection'),
  );
}

main().catch(async (error) => {
  logger.fatal({ err: error }, 'Failed to start server');
  await prisma.$disconnect().catch(() => undefined);
  process.exit(1);
});
