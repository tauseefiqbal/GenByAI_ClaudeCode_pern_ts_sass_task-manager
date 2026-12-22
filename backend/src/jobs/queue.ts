import { logger } from '@/config/logger';
import { isTest } from '@/config/env';

type JobFn = () => Promise<void>;

interface Job {
  name: string;
  run: JobFn;
  attempts: number;
  maxAttempts: number;
}

/**
 * Minimal in-process job queue with retry + exponential backoff. Used for side effects
 * (e.g. sending email) that must not block or fail the HTTP request. Jobs are best-effort;
 * swap for a durable queue (e.g. pg-boss / BullMQ) if guaranteed delivery is required.
 */
class JobQueue {
  private readonly pending = new Set<Promise<void>>();

  enqueue(name: string, run: JobFn, maxAttempts = 3): void {
    const job: Job = { name, run, attempts: 0, maxAttempts };
    const promise = this.execute(job).finally(() => this.pending.delete(promise));
    this.pending.add(promise);
  }

  private async execute(job: Job): Promise<void> {
    while (job.attempts < job.maxAttempts) {
      job.attempts += 1;
      try {
        await job.run();
        return;
      } catch (error) {
        logger.warn({ job: job.name, attempt: job.attempts, err: error }, 'Job attempt failed');
        if (job.attempts >= job.maxAttempts) {
          logger.error({ job: job.name }, 'Job permanently failed');
          return;
        }
        await new Promise((r) => setTimeout(r, isTest ? 5 : 2 ** job.attempts * 500));
      }
    }
  }

  /** Resolves once all queued jobs have settled (used for graceful shutdown and tests). */
  async drain(): Promise<void> {
    while (this.pending.size > 0) await Promise.allSettled([...this.pending]);
  }
}

export const jobQueue = new JobQueue();
