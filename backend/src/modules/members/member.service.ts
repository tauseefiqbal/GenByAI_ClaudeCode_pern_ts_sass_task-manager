import { ROLE_LABELS, type MemberDto, type OrgRole } from '@keystone/shared';
import { prisma } from '@/config/prisma';
import { BadRequestError, ForbiddenError, NotFoundError } from '@/errors/AppError';
import { buildPaginationMeta } from '@/utils/pagination';
import { fullName } from '@/utils/strings';
import type { ClientInfo } from '@/utils/request';
import { AuditAction, auditService } from '@/modules/audit/audit.service';
import { notificationService } from '@/modules/notifications/notification.service';
import { memberRepository, type MemberRow } from './member.repository';
import type { ListMembersQuery } from './member.schemas';

function toMemberDto(row: MemberRow, ownerId: string): MemberDto {
  return {
    id: row.id,
    userId: row.userId,
    email: row.user.email,
    firstName: row.user.firstName,
    lastName: row.user.lastName,
    fullName: fullName(row.user),
    avatarUrl: row.user.avatarUrl,
    role: row.role.key as OrgRole,
    joinedAt: row.joinedAt.toISOString(),
    isOwner: row.userId === ownerId,
  };
}

/** Actors may only manage members strictly below their own role level. */
function assertCanManage(tenant: Express.TenantContext, actorId: string, target: MemberRow) {
  if (target.userId === actorId)
    throw new BadRequestError('You cannot change your own membership here');
  if (target.userId === tenant.ownerId)
    throw new ForbiddenError('The organization owner cannot be modified', 'OWNER_PROTECTED');
  if (target.role.level >= tenant.roleLevel) {
    throw new ForbiddenError(
      'You can only manage members with a role below your own',
      'ROLE_HIERARCHY',
    );
  }
}

export const memberService = {
  async list(tenant: Express.TenantContext, q: ListMembersQuery) {
    const { rows, total } = await memberRepository.list(prisma, tenant.organizationId, q);
    return {
      items: rows.map((r) => toMemberDto(r, tenant.ownerId)),
      meta: buildPaginationMeta(q.page, q.pageSize, total),
    };
  },

  async updateRole(
    tenant: Express.TenantContext,
    actorId: string,
    memberId: string,
    roleKey: string,
    client: ClientInfo,
  ) {
    const target = await memberRepository.findInOrg(prisma, tenant.organizationId, memberId);
    if (!target) throw new NotFoundError('Member');
    assertCanManage(tenant, actorId, target);
    const role = await prisma.role.findUnique({ where: { key: roleKey } });
    if (!role || role.key === 'OWNER') throw new BadRequestError('Invalid role');
    if (role.level >= tenant.roleLevel) {
      throw new ForbiddenError('You can only assign roles below your own', 'ROLE_HIERARCHY');
    }
    if (role.key === target.role.key) return toMemberDto(target, tenant.ownerId);

    return prisma.$transaction(async (tx) => {
      await tx.organizationMember.update({ where: { id: target.id }, data: { roleId: role.id } });
      await auditService.record(tx, {
        action: AuditAction.MEMBER_ROLE_CHANGED,
        entityType: 'member',
        entityId: target.userId,
        organizationId: tenant.organizationId,
        actorId,
        metadata: { from: target.role.key, to: role.key, email: target.user.email },
        client,
      });
      await notificationService.notify(tx, {
        userId: target.userId,
        organizationId: tenant.organizationId,
        category: 'ORGANIZATION',
        title: 'Your role changed',
        body: `Your role is now ${ROLE_LABELS[role.key as OrgRole]}.`,
      });
      const updated = await memberRepository.findInOrg(tx, tenant.organizationId, target.id);
      return toMemberDto(updated!, tenant.ownerId);
    });
  },

  async remove(
    tenant: Express.TenantContext,
    actorId: string,
    memberId: string,
    client: ClientInfo,
  ) {
    const target = await memberRepository.findInOrg(prisma, tenant.organizationId, memberId);
    if (!target) throw new NotFoundError('Member');
    assertCanManage(tenant, actorId, target);
    await prisma.$transaction(async (tx) => {
      await tx.organizationMember.delete({ where: { id: target.id } });
      await tx.userPreference.updateMany({
        where: { userId: target.userId, defaultOrganizationId: tenant.organizationId },
        data: { defaultOrganizationId: null },
      });
      await auditService.record(tx, {
        action: AuditAction.MEMBER_REMOVED,
        entityType: 'member',
        entityId: target.userId,
        organizationId: tenant.organizationId,
        actorId,
        metadata: { email: target.user.email, role: target.role.key },
        client,
      });
      const org = await tx.organization.findUniqueOrThrow({
        where: { id: tenant.organizationId },
        select: { name: true },
      });
      await notificationService.notify(tx, {
        userId: target.userId,
        category: 'ORGANIZATION',
        title: 'Removed from organization',
        body: `You were removed from ${org.name}.`,
      });
    });
  },
};
