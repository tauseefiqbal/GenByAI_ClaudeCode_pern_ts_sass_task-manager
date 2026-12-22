import { z } from 'zod';
import type { PaginationMeta } from '@keystone/shared';
import { PAGINATION } from '@/config/constants';

/** Builds a list-query schema with a whitelisted set of sortable fields (prevents arbitrary orderBy). */
export function listQuerySchema<const T extends readonly [string, ...string[]]>(
  sortFields: T,
  defaultSort: T[number],
) {
  return z.object({
    page: z.coerce.number().int().min(1).max(100_000).default(1),
    pageSize: z.coerce
      .number()
      .int()
      .min(1)
      .max(PAGINATION.maxPageSize)
      .default(PAGINATION.defaultPageSize),
    search: z
      .string()
      .trim()
      .max(100)
      .optional()
      .transform((v) => (v ? v : undefined)),
    sortBy: z.enum(sortFields).default(defaultSort),
    sortOrder: z.enum(['asc', 'desc']).default('desc'),
  });
}

export function toSkipTake(page: number, pageSize: number) {
  return { skip: (page - 1) * pageSize, take: pageSize };
}

export function buildPaginationMeta(page: number, pageSize: number, total: number): PaginationMeta {
  return { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) };
}
