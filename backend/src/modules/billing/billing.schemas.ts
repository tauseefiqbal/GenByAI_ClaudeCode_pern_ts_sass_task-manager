import { z } from 'zod';
import { BILLING_INTERVALS, PLAN_CODES } from '@keystone/shared';

export const planChangeSchema = z.object({
  planCode: z.enum(PLAN_CODES),
  interval: z.enum(BILLING_INTERVALS).default('MONTH'),
});

export const trialSchema = z.object({ planCode: z.enum(PLAN_CODES) });

export const paymentsQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});
