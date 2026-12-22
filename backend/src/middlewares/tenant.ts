import type { RequestHandler } from 'express';
import { z } from 'zod';
import { PERMISSION_KEYS, type OrgRole, type Permission } from '@keystone/shared';
import { prisma } from '@/config/prisma';
import { NotFoundError } from '@/errors/AppError';
import { requireAuth } from '@/utils/request';

const uuid = z.uuid();
const SUPER_ADMIN_LEVEL = 1000;

/**
 * Resolves the organization in `:orgId` and the caller's membership in it.
 * Non-members receive 404 (not 403) so organization IDs cannot be enumerated.
 * All downstream services must scope queries with `req.tenant.organizationId`.
 */
export const loadTenant: RequestHandler = async (req, _res, next) => {
  const auth = requireAuth(req);
  const orgId = typeof req.params.orgId === 'string' ? req.params.orgId : '';
  if (!orgId || !uuid.safeParse(orgId).success) throw new NotFoundError('Organization');

  const membership = await prisma.organizationMember.findUnique({
    where: { organizationId_userId: { organizationId: orgId, userId: auth.userId } },
    select: {
      id: true,
      organization: { select: { id: true, ownerId: true, deletedAt: true } },
      role: {
        select: {
          key: true,
          level: true,
          permissions: { select: { permission: { select: { key: true } } } },
        },
      },
    },
  });

  if (membership && !membership.organization.deletedAt) {
    req.tenant = {
      organizationId: membership.organization.id,
      membershipId: membership.id,
      role: membership.role.key as OrgRole,
      roleLevel: membership.role.level,
      permissions: new Set(
        membership.role.permissions.map((rp) => rp.permission.key as Permission),
      ),
      ownerId: membership.organization.ownerId,
    };
    return next();
  }

  // Platform super-admins may operate any organization for support purposes (fully audited).
  if (auth.platformRole === 'SUPER_ADMIN') {
    const org = await prisma.organization.findFirst({
      where: { id: orgId, deletedAt: null },
      select: { id: true, ownerId: true },
    });
    if (org) {
      req.tenant = {
        organizationId: org.id,
        membershipId: null,
        role: 'OWNER',
        roleLevel: SUPER_ADMIN_LEVEL,
        permissions: new Set(PERMISSION_KEYS),
        ownerId: org.ownerId,
      };
      return next();
    }
  }

  throw new NotFoundError('Organization');
};
