import type { Prisma, User } from '@prisma/client';
import { ROLE_LABELS, type InvitationDto, type OrgRole } from '@keystone/shared';
import { prisma } from '@/config/prisma';
import { SECURITY } from '@/config/constants';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from '@/errors/AppError';
import { generateToken, hashToken } from '@/utils/crypto';
import { fullName } from '@/utils/strings';
import type { ClientInfo } from '@/utils/request';
import { mailTemplates, sendMail } from '@/services/mail.service';
import { AuditAction, auditService } from '@/modules/audit/audit.service';
import { notificationService } from '@/modules/notifications/notification.service';
import { assertWithinLimit } from '@/modules/billing/entitlement.service';
import { invitationRepository, type InvitationWithRelations } from './invitation.repository';

function toInvitationDto(inv: InvitationWithRelations): InvitationDto {
  const expired = inv.status === 'PENDING' && inv.expiresAt <= new Date();
  return {
    id: inv.id,
    email: inv.email,
    role: inv.role.key as OrgRole,
    status: expired ? 'EXPIRED' : inv.status,
    expiresAt: inv.expiresAt.toISOString(),
    createdAt: inv.createdAt.toISOString(),
    invitedBy: inv.invitedBy ? { id: inv.invitedBy.id, fullName: fullName(inv.invitedBy) } : null,
    organization: {
      id: inv.organization.id,
      name: inv.organization.name,
      slug: inv.organization.slug,
    },
  };
}

const invitationExpiry = () => new Date(Date.now() + SECURITY.invitationTtlDays * 86_400_000);

function assertUsable(inv: InvitationWithRelations | null): asserts inv is InvitationWithRelations {
  if (!inv || inv.organization.deletedAt) throw new NotFoundError('Invitation');
  if (inv.status !== 'PENDING')
    throw new ConflictError(
      `This invitation was already ${inv.status.toLowerCase()}`,
      'INVITATION_CLOSED',
    );
  if (inv.expiresAt <= new Date())
    throw new ConflictError('This invitation has expired', 'INVITATION_EXPIRED');
}

export const invitationService = {
  toDto: toInvitationDto,

  async create(
    tenant: Express.TenantContext,
    actor: { userId: string },
    input: { email: string; role: string },
    client: ClientInfo,
  ): Promise<InvitationDto> {
    const role = await prisma.role.findUnique({ where: { key: input.role } });
    if (!role || role.key === 'OWNER') throw new BadRequestError('Invalid role');
    if (role.level >= tenant.roleLevel) {
      throw new ForbiddenError(
        'You can only invite members with a role below your own',
        'ROLE_HIERARCHY',
      );
    }
    const existingMember = await prisma.organizationMember.findFirst({
      where: { organizationId: tenant.organizationId, user: { email: input.email } },
      select: { id: true },
    });
    if (existingMember)
      throw new ConflictError('This person is already a member', 'ALREADY_MEMBER');
    await assertWithinLimit(prisma, tenant.organizationId, 'members');

    const token = generateToken();
    const { invitation, inviter } = await prisma.$transaction(async (tx) => {
      // Expire stale pending invitations for this email so the partial unique index allows a new one.
      await tx.invitation.updateMany({
        where: {
          organizationId: tenant.organizationId,
          email: input.email,
          status: 'PENDING',
          expiresAt: { lte: new Date() },
        },
        data: { status: 'EXPIRED' },
      });
      const invitation = await invitationRepository
        .create(tx, {
          organizationId: tenant.organizationId,
          email: input.email,
          roleId: role.id,
          tokenHash: hashToken(token),
          invitedById: actor.userId,
          expiresAt: invitationExpiry(),
        })
        .catch((error: unknown) => {
          if (typeof error === 'object' && error && 'code' in error && error.code === 'P2002') {
            throw new ConflictError(
              'A pending invitation already exists for this email',
              'INVITATION_EXISTS',
            );
          }
          throw error;
        });
      await auditService.record(tx, {
        action: AuditAction.MEMBER_INVITED,
        entityType: 'invitation',
        entityId: invitation.id,
        organizationId: tenant.organizationId,
        actorId: actor.userId,
        metadata: { email: input.email, role: role.key },
        client,
      });
      const invitee = await tx.user.findUnique({
        where: { email: input.email },
        select: { id: true },
      });
      if (invitee) {
        await notificationService.notify(tx, {
          userId: invitee.id,
          organizationId: null,
          category: 'INVITATION',
          title: `Invitation to ${invitation.organization.name}`,
          body: `You were invited to join ${invitation.organization.name} as ${ROLE_LABELS[role.key as OrgRole]}.`,
          link: '/app/invitations',
        });
      }
      const inviter = await tx.user.findUniqueOrThrow({ where: { id: actor.userId } });
      return { invitation, inviter };
    });
    await sendMail(
      mailTemplates.invitation(
        input.email,
        fullName(inviter),
        invitation.organization.name,
        ROLE_LABELS[role.key as OrgRole],
        token,
      ),
    );
    return toInvitationDto(invitation);
  },

  async listForOrg(tenant: Express.TenantContext, status?: InvitationDto['status']) {
    const items = await invitationRepository.listForOrg(prisma, tenant.organizationId, status);
    return items.map(toInvitationDto);
  },

  async revoke(
    tenant: Express.TenantContext,
    actorId: string,
    invitationId: string,
    client: ClientInfo,
  ) {
    const inv = await invitationRepository.findInOrg(prisma, tenant.organizationId, invitationId);
    if (!inv) throw new NotFoundError('Invitation');
    await prisma.$transaction(async (tx) => {
      const ok = await invitationRepository.transition(tx, inv.id, 'PENDING', {
        status: 'REVOKED',
        respondedAt: new Date(),
      });
      if (!ok)
        throw new ConflictError('Only pending invitations can be revoked', 'INVITATION_CLOSED');
      await auditService.record(tx, {
        action: AuditAction.MEMBER_INVITATION_REVOKED,
        entityType: 'invitation',
        entityId: inv.id,
        organizationId: tenant.organizationId,
        actorId,
        metadata: { email: inv.email },
        client,
      });
    });
  },

  async resend(
    tenant: Express.TenantContext,
    actorId: string,
    invitationId: string,
    client: ClientInfo,
  ) {
    const inv = await invitationRepository.findInOrg(prisma, tenant.organizationId, invitationId);
    if (!inv || inv.status !== 'PENDING') throw new NotFoundError('Pending invitation');
    const token = generateToken();
    const [updated, inviter] = await prisma.$transaction(async (tx) => {
      const updated = await tx.invitation.update({
        where: { id: inv.id },
        data: { tokenHash: hashToken(token), expiresAt: invitationExpiry() },
        include: {
          role: { select: { key: true, name: true, level: true } },
          organization: { select: { id: true, name: true, slug: true, deletedAt: true } },
          invitedBy: { select: { id: true, firstName: true, lastName: true } },
        },
      });
      await auditService.record(tx, {
        action: AuditAction.MEMBER_INVITATION_RESENT,
        entityType: 'invitation',
        entityId: inv.id,
        organizationId: tenant.organizationId,
        actorId,
        metadata: { email: inv.email },
        client,
      });
      return [updated, await tx.user.findUniqueOrThrow({ where: { id: actorId } })] as const;
    });
    await sendMail(
      mailTemplates.invitation(
        inv.email,
        fullName(inviter),
        inv.organization.name,
        ROLE_LABELS[inv.role.key as OrgRole],
        token,
      ),
    );
    return toInvitationDto(updated);
  },

  async listMine(email: string) {
    return (await invitationRepository.listPendingForEmail(prisma, email)).map(toInvitationDto);
  },

  /** Public preview for the invitation landing page. The token itself is the credential. */
  async previewByToken(token: string) {
    const inv = await invitationRepository.findByTokenHash(prisma, hashToken(token));
    if (!inv || inv.organization.deletedAt) throw new NotFoundError('Invitation');
    return toInvitationDto(inv);
  },

  /** Core acceptance: creates the membership and closes the invitation inside the caller's transaction. */
  async acceptWithinTx(
    tx: Prisma.TransactionClient,
    inv: InvitationWithRelations | null,
    user: Pick<User, 'id' | 'email' | 'firstName' | 'lastName'>,
    client: Partial<ClientInfo>,
  ): Promise<string> {
    assertUsable(inv);
    if (inv.email !== user.email) {
      throw new ForbiddenError(
        'This invitation was sent to a different email address',
        'INVITATION_EMAIL_MISMATCH',
      );
    }
    const claimed = await invitationRepository.transition(tx, inv.id, 'PENDING', {
      status: 'ACCEPTED',
      respondedAt: new Date(),
    });
    if (!claimed)
      throw new ConflictError('This invitation is no longer pending', 'INVITATION_CLOSED');

    const existing = await tx.organizationMember.findUnique({
      where: { organizationId_userId: { organizationId: inv.organizationId, userId: user.id } },
    });
    if (!existing) {
      await tx.organizationMember.create({
        data: {
          organizationId: inv.organizationId,
          userId: user.id,
          roleId: inv.roleId,
          invitedById: inv.invitedById,
        },
      });
    }
    await tx.userPreference.upsert({
      where: { userId: user.id },
      create: { userId: user.id, defaultOrganizationId: inv.organizationId },
      update: {},
    });
    await auditService.record(tx, {
      action: AuditAction.MEMBER_JOINED,
      entityType: 'member',
      entityId: user.id,
      organizationId: inv.organizationId,
      actorId: user.id,
      metadata: { invitationId: inv.id, role: inv.role.key },
      client,
    });
    await notificationService.notifyOrgRoles(
      tx,
      inv.organizationId,
      ['OWNER', 'ADMIN'],
      {
        category: 'ORGANIZATION',
        title: 'New member joined',
        body: `${fullName(user)} joined ${inv.organization.name} as ${ROLE_LABELS[inv.role.key as OrgRole]}.`,
        link: '/app/members',
      },
      user.id,
    );
    return inv.organizationId;
  },

  async acceptByTokenWithinTx(
    tx: Prisma.TransactionClient,
    token: string,
    user: Pick<User, 'id' | 'email' | 'firstName' | 'lastName'>,
    client: Partial<ClientInfo>,
  ) {
    const inv = await invitationRepository.findByTokenHash(tx, hashToken(token));
    return this.acceptWithinTx(tx, inv, user, client);
  },

  async acceptByToken(userId: string, token: string, client: ClientInfo) {
    return prisma.$transaction(async (tx) => {
      const user = await tx.user.findUniqueOrThrow({ where: { id: userId } });
      const orgId = await this.acceptByTokenWithinTx(tx, token, user, client);
      // Possessing the emailed token proves ownership of the address.
      if (!user.emailVerifiedAt)
        await tx.user.update({ where: { id: user.id }, data: { emailVerifiedAt: new Date() } });
      return { organizationId: orgId };
    });
  },

  async acceptById(auth: Express.AuthContext, invitationId: string, client: ClientInfo) {
    if (!auth.emailVerified) {
      throw new ForbiddenError(
        'Verify your email address before accepting invitations',
        'EMAIL_NOT_VERIFIED',
      );
    }
    return prisma.$transaction(async (tx) => {
      const user = await tx.user.findUniqueOrThrow({ where: { id: auth.userId } });
      const inv = await invitationRepository.findById(tx, invitationId);
      if (!inv || inv.email !== user.email) throw new NotFoundError('Invitation');
      return { organizationId: await this.acceptWithinTx(tx, inv, user, client) };
    });
  },

  async reject(auth: Express.AuthContext, invitationId: string, client: ClientInfo) {
    const inv = await invitationRepository.findById(prisma, invitationId);
    if (!inv || inv.email !== auth.email) throw new NotFoundError('Invitation');
    await prisma.$transaction(async (tx) => {
      const ok = await invitationRepository.transition(tx, inv.id, 'PENDING', {
        status: 'REJECTED',
        respondedAt: new Date(),
      });
      if (!ok) throw new ConflictError('This invitation is no longer pending', 'INVITATION_CLOSED');
      await auditService.record(tx, {
        action: AuditAction.MEMBER_INVITATION_REJECTED,
        entityType: 'invitation',
        entityId: inv.id,
        organizationId: inv.organizationId,
        actorId: auth.userId,
        client,
      });
      if (inv.invitedById) {
        await notificationService.notify(tx, {
          userId: inv.invitedById,
          organizationId: inv.organizationId,
          category: 'INVITATION',
          title: 'Invitation declined',
          body: `${inv.email} declined the invitation to ${inv.organization.name}.`,
          link: '/app/members',
        });
      }
    });
  },
};
