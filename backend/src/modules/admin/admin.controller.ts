import type { Request, Response } from 'express';
import type { Prisma } from '@prisma/client';
import { z } from 'zod';
import type { Permission } from '@keystone/shared';
import { prisma } from '@/config/prisma';
import { BadRequestError, NotFoundError } from '@/errors/AppError';
import { getQuery } from '@/middlewares/validate';
import { buildPaginationMeta, listQuerySchema, toSkipTake } from '@/utils/pagination';
import { getClientInfo, param, requireAuth } from '@/utils/request';
import { sendPaginated, sendSuccess } from '@/utils/response';
import { fullName } from '@/utils/strings';
import { AuditAction, auditService } from '@/modules/audit/audit.service';
import { sessionRepository } from '@/modules/auth/session.repository';
import { roleService } from '@/modules/roles/role.service';
import { toUserDto } from '@/modules/users/user.mapper';

export const adminUsersQuery = listQuerySchema(
  ['createdAt', 'email', 'lastLoginAt'] as const,
  'createdAt',
).extend({
  status: z.enum(['ACTIVE', 'DEACTIVATED']).optional(),
});
export const adminOrgsQuery = listQuerySchema(['createdAt', 'name'] as const, 'createdAt');
export const userStatusSchema = z.object({ status: z.enum(['ACTIVE', 'DEACTIVATED']) });
export const userIdParams = z.object({ userId: z.uuid() });
export const roleIdParams = z.object({ roleId: z.uuid() });
export const rolePermissionsSchema = z.object({
  permissions: z.array(z.string().max(64)).max(100),
});

/** Platform administration — mounted behind `requireSuperAdmin`. */
export const adminController = {
  async stats(_req: Request, res: Response) {
    const [users, activeUsers, organizations, projects, subscriptions] = await Promise.all([
      prisma.user.count(),
      prisma.user.count({ where: { status: 'ACTIVE' } }),
      prisma.organization.count({ where: { deletedAt: null } }),
      prisma.project.count({ where: { deletedAt: null } }),
      prisma.subscription.groupBy({ by: ['status'], _count: { _all: true } }),
    ]);
    sendSuccess(res, {
      users,
      activeUsers,
      organizations,
      projects,
      subscriptionsByStatus: Object.fromEntries(
        subscriptions.map((s) => [s.status, s._count._all]),
      ),
    });
  },

  async users(req: Request, res: Response) {
    const q = getQuery<z.infer<typeof adminUsersQuery>>(req);
    const where: Prisma.UserWhereInput = {
      ...(q.status ? { status: q.status } : {}),
      ...(q.search
        ? {
            OR: [
              { email: { contains: q.search, mode: 'insensitive' } },
              { firstName: { contains: q.search, mode: 'insensitive' } },
              { lastName: { contains: q.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const [rows, total] = await Promise.all([
      prisma.user.findMany({
        where,
        orderBy: { [q.sortBy]: q.sortOrder },
        ...toSkipTake(q.page, q.pageSize),
      }),
      prisma.user.count({ where }),
    ]);
    sendPaginated(
      res,
      rows.map(toUserDto),
      buildPaginationMeta(q.page, q.pageSize, total),
      'Users',
    );
  },

  async setUserStatus(req: Request, res: Response) {
    const auth = requireAuth(req);
    const userId = param(req, 'userId');
    if (userId === auth.userId) throw new BadRequestError('You cannot change your own status');
    const status = req.body.status as 'ACTIVE' | 'DEACTIVATED';
    const user = await prisma.$transaction(async (tx) => {
      const existing = await tx.user.findUnique({ where: { id: userId } });
      if (!existing) throw new NotFoundError('User');
      const updated = await tx.user.update({
        where: { id: userId },
        data: { status, deactivatedAt: status === 'DEACTIVATED' ? new Date() : null },
      });
      if (status === 'DEACTIVATED')
        await sessionRepository.revokeAllForUser(tx, userId, 'admin_deactivated');
      await auditService.record(tx, {
        action:
          status === 'DEACTIVATED' ? AuditAction.USER_DEACTIVATED : AuditAction.USER_REACTIVATED,
        entityType: 'user',
        entityId: userId,
        actorId: auth.userId,
        metadata: { byAdmin: true },
        client: getClientInfo(req),
      });
      return updated;
    });
    sendSuccess(res, toUserDto(user), 'User status updated');
  },

  async organizations(req: Request, res: Response) {
    const q = getQuery<z.infer<typeof adminOrgsQuery>>(req);
    const where: Prisma.OrganizationWhereInput = {
      deletedAt: null,
      ...(q.search
        ? {
            OR: [
              { name: { contains: q.search, mode: 'insensitive' } },
              { slug: { contains: q.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const [rows, total] = await Promise.all([
      prisma.organization.findMany({
        where,
        orderBy: { [q.sortBy]: q.sortOrder },
        ...toSkipTake(q.page, q.pageSize),
        include: {
          owner: { select: { firstName: true, lastName: true, email: true } },
          subscription: { select: { status: true, plan: { select: { code: true } } } },
          _count: { select: { members: true, projects: { where: { deletedAt: null } } } },
        },
      }),
      prisma.organization.count({ where }),
    ]);
    const items = rows.map((o) => ({
      id: o.id,
      name: o.name,
      slug: o.slug,
      createdAt: o.createdAt.toISOString(),
      owner: { fullName: fullName(o.owner), email: o.owner.email },
      planCode: o.subscription?.plan.code ?? 'FREE',
      subscriptionStatus: o.subscription?.status ?? null,
      memberCount: o._count.members,
      projectCount: o._count.projects,
    }));
    sendPaginated(res, items, buildPaginationMeta(q.page, q.pageSize, total), 'Organizations');
  },

  async setRolePermissions(req: Request, res: Response) {
    const dto = await roleService.setPermissions(
      param(req, 'roleId'),
      req.body.permissions as Permission[],
      requireAuth(req).userId,
      getClientInfo(req),
    );
    sendSuccess(res, dto, 'Role permissions updated');
  },
};
