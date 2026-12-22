import { z } from 'zod';
import { listQuerySchema } from '@/utils/pagination';

export const PROJECT_STATUSES = ['PLANNING', 'ACTIVE', 'ON_HOLD', 'COMPLETED', 'ARCHIVED'] as const;
export const PROJECT_PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'] as const;

const dateOnly = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD')
  .refine((v) => !Number.isNaN(Date.parse(`${v}T00:00:00Z`)), 'Invalid date');

const base = {
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(160),
  description: z.string().trim().max(5000).nullable().optional(),
  status: z.enum(PROJECT_STATUSES).optional(),
  priority: z.enum(PROJECT_PRIORITIES).optional(),
  startDate: dateOnly.nullable().optional(),
  dueDate: dateOnly.nullable().optional(),
  budgetCents: z
    .number()
    .int()
    .min(0)
    .max(2_000_000_000, 'Budget must be at most 20,000,000.00')
    .nullable()
    .optional(),
};

const datesInOrder = (v: { startDate?: string | null; dueDate?: string | null }) =>
  !v.startDate || !v.dueDate || v.startDate <= v.dueDate;

export const createProjectSchema = z.object(base).refine(datesInOrder, {
  path: ['dueDate'],
  message: 'Due date must be on or after the start date',
});
export type CreateProjectInput = z.infer<typeof createProjectSchema>;

export const updateProjectSchema = z
  .object({ ...base, name: base.name.optional() })
  .refine((v) => Object.keys(v).length > 0, 'Provide at least one field to update')
  .refine(datesInOrder, {
    path: ['dueDate'],
    message: 'Due date must be on or after the start date',
  });
export type UpdateProjectInput = z.infer<typeof updateProjectSchema>;

export const projectParams = z.object({ orgId: z.uuid(), projectId: z.uuid() });

export const listProjectsQuery = listQuerySchema(
  ['createdAt', 'updatedAt', 'name', 'dueDate', 'priority', 'status'] as const,
  'createdAt',
).extend({
  status: z.enum(PROJECT_STATUSES).optional(),
  priority: z.enum(PROJECT_PRIORITIES).optional(),
});
export type ListProjectsQuery = z.infer<typeof listProjectsQuery>;
