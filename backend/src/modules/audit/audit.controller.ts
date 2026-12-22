import type { Request, Response } from 'express';
import type { Prisma } from '@prisma/client';
import { z } from 'zod';
import type { AuditLogDto } from '@keystone/shared';
import { prisma } from '@/config/prisma';
import { getQuery } from '@/middlewares/validate';
import { buildPaginationMeta, toSkipTake } from '@/utils/pagination';
import { requireTenant } from '@/utils/request';
import { sendPaginated } from '@/utils/response';
import { fullName } from '@/utils/strings';

export const listAuditQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
  action: z
    .string()
    .trim()
    .max(64)
    .regex(/^[a-z_.]+$/)
    .optional(),
  entityType: z
    .string()
    .trim()
    .max(64)
    .regex(/^[a-z_]+$/)
    .optional(),
  actorId: z.uuid().optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
});
type ListAuditQuery = z.infer<typeof listAuditQuery>;

export const auditInclude = {
  actor: { select: { id: true, firstName: true, lastName: true, email: true } },
} satisfies Prisma.AuditLogInclude;

export function toAuditDto(
  row: Prisma.AuditLogGetPayload<{ include: typeof auditInclude }>,
): AuditLogDto {
  return {
    id: row.id,
    action: row.action,
    entityType: row.entityType,
    entityId: row.entityId,
    metadata: (row.metadata as Record<string, unknown> | null) ?? null,
    ipAddress: row.ipAddress,
    createdAt: row.createdAt.toISOString(),
    actor: row.actor
      ? { id: row.actor.id, fullName: fullName(row.actor), email: row.actor.email }
      : null,
  };
}

export const auditController = {
  async list(req: Request, res: Response) {
    const { organizationId } = requireTenant(req);
    const q = getQuery<ListAuditQuery>(req);
    const where: Prisma.AuditLogWhereInput = {
      organizationId,
      ...(q.action ? { action: q.action } : {}),
      ...(q.entityType ? { entityType: q.entityType } : {}),
      ...(q.actorId ? { actorId: q.actorId } : {}),
      ...(q.from || q.to
        ? { createdAt: { ...(q.from ? { gte: q.from } : {}), ...(q.to ? { lte: q.to } : {}) } }
        : {}),
    };
    const [rows, total] = await Promise.all([
      prisma.auditLog.findMany({
        where,
        include: auditInclude,
        orderBy: { createdAt: q.sortOrder },
        ...toSkipTake(q.page, q.pageSize),
      }),
      prisma.auditLog.count({ where }),
    ]);
    sendPaginated(
      res,
      rows.map(toAuditDto),
      buildPaginationMeta(q.page, q.pageSize, total),
      'Audit log',
    );
  },
};
