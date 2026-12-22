import './runtime-env';
import { runAllTasks } from '@/jobs/scheduler';

/** Replaces the in-process scheduler, which cannot run between function invocations. */
export default async (): Promise<void> => {
  await runAllTasks();
};
