import {
  OWNER_LOCKED_PERMISSIONS,
  PERMISSION_KEYS,
  type OrgRole,
  type Permission,
  type RoleDto,
} from '@keystone/shared';
import { prisma } from '@/config/prisma';
import { BadRequestError, NotFoundError } from '@/errors/AppError';
import type { ClientInfo } from '@/utils/request';
import { AuditAction, auditService } from '@/modules/audit/audit.service';

const roleInclude = { permissions: { select: { permission: { select: { key: true } } } } } as const;

type RoleWithPermissions = Awaited<
  ReturnType<typeof prisma.role.findMany<{ include: typeof roleInclude }>>
>[number];

function toRoleDto(role: RoleWithPermissions): RoleDto {
  return {
    id: role.id,
    key: role.key as OrgRole,
    name: role.name,
    description: role.description,
    level: role.level,
    permissions: role.permissions.map((p) => p.permission.key as Permission).sort(),
  };
}

export const roleService = {
  async list(): Promise<RoleDto[]> {
    const roles = await prisma.role.findMany({ include: roleInclude, orderBy: { level: 'desc' } });
    return roles.map(toRoleDto);
  },

  async listPermissions() {
    return prisma.permission.findMany({
      orderBy: [{ group: 'asc' }, { key: 'asc' }],
      select: { key: true, group: true, description: true },
    });
  },

  /** Replaces a role's permission set (platform SUPER_ADMIN only). OWNER keeps its lock-out-protection permissions. */
  async setPermissions(
    roleId: string,
    permissions: Permission[],
    actorId: string,
    client: ClientInfo,
  ): Promise<RoleDto> {
    const role = await prisma.role.findUnique({ where: { id: roleId }, include: roleInclude });
    if (!role) throw new NotFoundError('Role');
    const unique = [...new Set(permissions)];
    const invalid = unique.filter((p) => !PERMISSION_KEYS.includes(p));
    if (invalid.length) throw new BadRequestError(`Unknown permissions: ${invalid.join(', ')}`);
    if (role.key === 'OWNER') {
      const missing = OWNER_LOCKED_PERMISSIONS.filter((p) => !unique.includes(p));
      if (missing.length)
        throw new BadRequestError(
          `The Owner role must keep: ${missing.join(', ')}`,
          'OWNER_PERMISSIONS_LOCKED',
        );
    }
    const before = role.permissions.map((p) => p.permission.key);

    return prisma.$transaction(async (tx) => {
      const rows = await tx.permission.findMany({
        where: { key: { in: unique } },
        select: { id: true },
      });
      await tx.rolePermission.deleteMany({ where: { roleId } });
      await tx.rolePermission.createMany({
        data: rows.map((r) => ({ roleId, permissionId: r.id })),
      });
      await auditService.record(tx, {
        action: AuditAction.ROLE_PERMISSIONS_CHANGED,
        entityType: 'role',
        entityId: roleId,
        actorId,
        metadata: {
          role: role.key,
          added: unique.filter((p) => !before.includes(p)),
          removed: before.filter((p) => !unique.includes(p as Permission)),
        },
        client,
      });
      return toRoleDto(
        await tx.role.findUniqueOrThrow({ where: { id: roleId }, include: roleInclude }),
      );
    });
  },
};
