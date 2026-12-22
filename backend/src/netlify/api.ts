import './runtime-env';
import type { Context } from '@netlify/functions';
import { createApp } from '@/app';
import { jobQueue } from '@/jobs/queue';
import { createFetchHandler } from './adapter';

const handle = createFetchHandler(createApp());

/** Serves the whole Express API. Requests on the same instance reuse the app and Prisma client. */
export default async (request: Request, context: Context): Promise<Response> => {
  const response = await handle(request, context.ip);
  // Emails are queued in memory; keep the instance alive until they have been sent.
  context.waitUntil(jobQueue.drain());
  return response;
};
