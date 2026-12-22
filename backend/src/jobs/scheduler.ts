import { prisma } from '@/config/prisma';
import { logger } from '@/config/logger';
import { billingService } from '@/modules/billing/billing.service';

const DAY = 86_400_000;

interface ScheduledTask {
  name: string;
  intervalMs: number;
  run: () => Promise<unknown>;
}

/**
 * Periodic maintenance. Every task is idempotent, so running on several instances concurrently
 * is safe (at worst, duplicated no-op work). Swap for a dedicated worker/cron at larger scale.
 */
const tasks: ScheduledTask[] = [
  {
    name: 'expire-trials',
    intervalMs: 10 * 60_000,
    run: () => billingService.expireTrials(),
  },
  {
    name: 'expire-invitations',
    intervalMs: 30 * 60_000,
    run: () =>
      prisma.invitation.updateMany({
        where: { status: 'PENDING', expiresAt: { lte: new Date() } },
        data: { status: 'EXPIRED' },
      }),
  },
  {
    name: 'purge-stale-auth-records',
    intervalMs: 6 * 60 * 60_000,
    run: async () => {
      const cutoff = new Date(Date.now() - 7 * DAY);
      const tokens = await prisma.verificationToken.deleteMany({
        where: { OR: [{ expiresAt: { lt: cutoff } }, { usedAt: { lt: cutoff } }] },
      });
      const refresh = await prisma.refreshToken.deleteMany({
        where: { OR: [{ expiresAt: { lt: cutoff } }, { usedAt: { lt: cutoff } }] },
      });
      const sessions = await prisma.session.deleteMany({
        where: {
          OR: [
            { expiresAt: { lt: cutoff } },
            { revokedAt: { lt: new Date(Date.now() - 30 * DAY) } },
          ],
        },
      });
      return { tokens: tokens.count, refresh: refresh.count, sessions: sessions.count };
    },
  },
];

const timers: NodeJS.Timeout[] = [];

async function runSafely(task: ScheduledTask) {
  try {
    const result = await task.run();
    logger.debug({ task: task.name, result }, 'Scheduled task completed');
  } catch (error) {
    logger.error({ err: error, task: task.name }, 'Scheduled task failed');
  }
}

/** Runs every task once. For platforms where an external cron replaces the in-process timers. */
export async function runAllTasks(): Promise<void> {
  for (const task of tasks) await runSafely(task);
}

export function startScheduler(): void {
  for (const task of tasks) {
    const initial = setTimeout(() => void runSafely(task), 15_000 + Math.random() * 15_000);
    const timer = setInterval(() => void runSafely(task), task.intervalMs);
    initial.unref();
    timer.unref();
    timers.push(initial, timer);
  }
  logger.info({ tasks: tasks.map((t) => t.name) }, 'Background scheduler started');
}

export function stopScheduler(): void {
  for (const t of timers) clearInterval(t);
  timers.length = 0;
}
