import type { Prisma } from '@prisma/client';
import type {
  CurrentMembershipDto,
  MembershipSummaryDto,
  OrgRole,
  Permission,
  PlanCode,
} from '@keystone/shared';
import { prisma, type DbClient } from '@/config/prisma';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from '@/errors/AppError';
import { generateToken } from '@/utils/crypto';
import { slugify } from '@/utils/strings';
import type { ClientInfo } from '@/utils/request';
import { AuditAction, auditService } from '@/modules/audit/audit.service';
import { notificationService } from '@/modules/notifications/notification.service';
import {
  getEffectivePlan,
  getFreePlan,
  isEntitled,
  planFeatures,
} from '@/modules/billing/entitlement.service';
import { userRepository } from '@/modules/users/user.repository';
import { toOrganizationDto } from './organization.mapper';
import { organizationRepository } from './organization.repository';
import type { CreateOrganizationInput, UpdateOrganizationInput } from './organization.schemas';

async function uniqueSlug(db: DbClient, base: string): Promise<string> {
  const root = slugify(base) || 'workspace';
  let candidate = root.length >= 3 ? root : `${root}-org`;
  for (let i = 0; i < 5; i += 1) {
    if (!(await organizationRepository.slugExists(db, candidate))) return candidate;
    candidate = `${root}-${generateToken(3)
      .toLowerCase()
      .replace(/[^a-z0-9]/g, 'x')}`;
  }
  throw new ConflictError('Could not generate a unique organization slug, please choose one');
}

export const organizationService = {
  /**
   * Creates an organization with its OWNER membership and FREE subscription.
   * Must run inside a transaction so the tenant is never left half-provisioned.
   */
  async createWithinTx(
    tx: Prisma.TransactionClient,
    ownerId: string,
    input: CreateOrganizationInput,
    client: Partial<ClientInfo>,
  ) {
    let slug: string;
    if (input.slug) {
      if (await organizationRepository.slugExists(tx, input.slug)) {
        throw new ConflictError('This organization URL is already taken', 'SLUG_TAKEN');
      }
      slug = input.slug;
    } else {
      slug = await uniqueSlug(tx, input.name);
    }

    const [ownerRole, freePlan] = await Promise.all([
      organizationRepository.findRoleByKey(tx, 'OWNER'),
      getFreePlan(tx),
    ]);
    if (!ownerRole) throw new Error('System roles are not initialised');

    const org = await organizationRepository.create(tx, { name: input.name, slug, ownerId });
    await organizationRepository.createMembership(tx, {
      organizationId: org.id,
      userId: ownerId,
      roleId: ownerRole.id,
    });
    await tx.subscription.create({
      data: {
        organizationId: org.id,
        planId: freePlan.id,
        status: 'ACTIVE',
        currentPeriodStart: new Date(),
      },
    });
    await tx.userPreference.upsert({
      where: { userId: ownerId },
      create: { userId: ownerId, defaultOrganizationId: org.id },
      update: { defaultOrganizationId: org.id },
    });
    await auditService.record(tx, {
      action: AuditAction.ORG_CREATED,
      entityType: 'organization',
      entityId: org.id,
      organizationId: org.id,
      actorId: ownerId,
      metadata: { name: org.name, slug: org.slug },
      client,
    });
    return org;
  },

  async create(ownerId: string, input: CreateOrganizationInput, client: ClientInfo) {
    const org = await prisma.$transaction((tx) => this.createWithinTx(tx, ownerId, input, client));
    return toOrganizationDto(org);
  },

  async listForUser(userId: string): Promise<MembershipSummaryDto[]> {
    const memberships = await userRepository.listMemberships(prisma, userId);
    return memberships.map((m) => {
      const sub = m.organization.subscription;
      const planCode = (
        sub && ['ACTIVE', 'TRIALING', 'PAST_DUE'].includes(sub.status) ? sub.plan.code : 'FREE'
      ) as PlanCode;
      return {
        organizationId: m.organization.id,
        organizationName: m.organization.name,
        organizationSlug: m.organization.slug,
        role: m.role.key as OrgRole,
        planCode,
      };
    });
  },

  /** The caller's effective context in an organization: role, permissions and plan features. */
  async getCurrentMembership(tenant: Express.TenantContext): Promise<CurrentMembershipDto> {
    const org = await organizationRepository.findActiveById(prisma, tenant.organizationId);
    if (!org) throw new NotFoundError('Organization');
    const { plan, subscription } = await getEffectivePlan(prisma, org.id);
    return {
      organization: toOrganizationDto(org),
      role: tenant.role,
      roleLevel: tenant.roleLevel,
      permissions: [...tenant.permissions].sort() as Permission[],
      features: planFeatures(plan),
      planCode: (isEntitled(subscription) ? subscription.plan.code : plan.code) as PlanCode,
    };
  },

  async update(
    tenant: Express.TenantContext,
    actorId: string,
    input: UpdateOrganizationInput,
    client: ClientInfo,
  ) {
    return prisma.$transaction(async (tx) => {
      const before = await organizationRepository.findActiveById(tx, tenant.organizationId);
      if (!before) throw new NotFoundError('Organization');
      if (
        input.slug &&
        input.slug !== before.slug &&
        (await organizationRepository.slugExists(tx, input.slug, before.id))
      ) {
        throw new ConflictError('This organization URL is already taken', 'SLUG_TAKEN');
      }
      const org = await organizationRepository.update(tx, before.id, {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.slug !== undefined ? { slug: input.slug } : {}),
        ...(input.logoUrl !== undefined ? { logoUrl: input.logoUrl } : {}),
      });
      await auditService.record(tx, {
        action: AuditAction.ORG_UPDATED,
        entityType: 'organization',
        entityId: org.id,
        organizationId: org.id,
        actorId,
        metadata: { changes: input, previous: { name: before.name, slug: before.slug } },
        client,
      });
      return toOrganizationDto(org);
    });
  },

  /** Soft-deletes the organization. Active paid subscriptions must be canceled first. */
  async remove(
    tenant: Express.TenantContext,
    actorId: string,
    confirmName: string,
    client: ClientInfo,
  ) {
    await prisma.$transaction(async (tx) => {
      const org = await organizationRepository.findActiveById(tx, tenant.organizationId);
      if (!org) throw new NotFoundError('Organization');
      if (org.name !== confirmName)
        throw new BadRequestError('Organization name does not match', 'CONFIRMATION_MISMATCH');
      const sub = await tx.subscription.findUnique({ where: { organizationId: org.id } });
      if (
        sub?.stripeSubscriptionId &&
        ['ACTIVE', 'TRIALING', 'PAST_DUE'].includes(sub.status) &&
        !sub.cancelAtPeriodEnd
      ) {
        throw new ConflictError(
          'Cancel the paid subscription before deleting the organization',
          'ACTIVE_SUBSCRIPTION',
        );
      }
      const members = await tx.organizationMember.findMany({
        where: { organizationId: org.id },
        select: { userId: true },
      });
      await organizationRepository.update(tx, org.id, {
        deletedAt: new Date(),
        slug: `${org.slug.slice(0, 50)}-deleted-${org.id.slice(0, 8)}`,
      });
      await tx.invitation.updateMany({
        where: { organizationId: org.id, status: 'PENDING' },
        data: { status: 'REVOKED' },
      });
      await tx.userPreference.updateMany({
        where: { defaultOrganizationId: org.id },
        data: { defaultOrganizationId: null },
      });
      await auditService.record(tx, {
        action: AuditAction.ORG_DELETED,
        entityType: 'organization',
        entityId: org.id,
        organizationId: org.id,
        actorId,
        metadata: { name: org.name },
        client,
      });
      await notificationService.notifyMany(
        tx,
        members.map((m) => m.userId).filter((id) => id !== actorId),
        {
          category: 'ORGANIZATION',
          title: 'Organization deleted',
          body: `${org.name} was deleted by its owner.`,
        },
      );
    });
  },

  async transferOwnership(
    tenant: Express.TenantContext,
    actorId: string,
    newOwnerUserId: string,
    client: ClientInfo,
  ) {
    if (newOwnerUserId === tenant.ownerId)
      throw new BadRequestError('This user already owns the organization');
    return prisma.$transaction(async (tx) => {
      const [target, ownerRole, adminRole] = await Promise.all([
        organizationRepository.findMembership(tx, tenant.organizationId, newOwnerUserId),
        organizationRepository.findRoleByKey(tx, 'OWNER'),
        organizationRepository.findRoleByKey(tx, 'ADMIN'),
      ]);
      if (!target) throw new NotFoundError('Member');
      if (!ownerRole || !adminRole) throw new Error('System roles are not initialised');
      await tx.organizationMember.update({
        where: { id: target.id },
        data: { roleId: ownerRole.id },
      });
      await tx.organizationMember.updateMany({
        where: { organizationId: tenant.organizationId, userId: tenant.ownerId },
        data: { roleId: adminRole.id },
      });
      const org = await organizationRepository.update(tx, tenant.organizationId, {
        ownerId: newOwnerUserId,
      });
      await auditService.record(tx, {
        action: AuditAction.ORG_OWNERSHIP_TRANSFERRED,
        entityType: 'organization',
        entityId: org.id,
        organizationId: org.id,
        actorId,
        metadata: { fromUserId: tenant.ownerId, toUserId: newOwnerUserId },
        client,
      });
      await notificationService.notify(tx, {
        userId: newOwnerUserId,
        organizationId: org.id,
        category: 'ORGANIZATION',
        title: 'You are now the owner',
        body: `Ownership of ${org.name} was transferred to you.`,
        link: '/app/settings/organization',
      });
      return toOrganizationDto(org);
    });
  },

  async leave(tenant: Express.TenantContext, userId: string, client: ClientInfo) {
    if (!tenant.membershipId)
      throw new BadRequestError('You are not a member of this organization');
    if (tenant.ownerId === userId) {
      throw new ForbiddenError(
        'Owners must transfer ownership before leaving',
        'OWNER_CANNOT_LEAVE',
      );
    }
    await prisma.$transaction(async (tx) => {
      await tx.organizationMember.delete({ where: { id: tenant.membershipId! } });
      await tx.userPreference.updateMany({
        where: { userId, defaultOrganizationId: tenant.organizationId },
        data: { defaultOrganizationId: null },
      });
      await auditService.record(tx, {
        action: AuditAction.MEMBER_LEFT,
        entityType: 'member',
        entityId: userId,
        organizationId: tenant.organizationId,
        actorId: userId,
        client,
      });
    });
  },
};
