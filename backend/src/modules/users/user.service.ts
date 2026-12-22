import type { UserDto, UserPreferencesDto } from '@keystone/shared';
import type { z } from 'zod';
import { prisma } from '@/config/prisma';
import { BadRequestError, ConflictError, NotFoundError } from '@/errors/AppError';
import { verifyPassword } from '@/utils/password';
import type { ClientInfo } from '@/utils/request';
import { AuditAction, auditService } from '@/modules/audit/audit.service';
import { sessionRepository } from '@/modules/auth/session.repository';
import { toPreferencesDto, toUserDto } from './user.mapper';
import { userRepository } from './user.repository';
import type { updatePreferencesSchema, updateProfileSchema } from './user.schemas';

export const userService = {
  async updateProfile(
    userId: string,
    input: z.infer<typeof updateProfileSchema>,
    client: ClientInfo,
  ): Promise<UserDto> {
    return prisma.$transaction(async (tx) => {
      const user = await userRepository.update(tx, userId, input);
      await auditService.record(tx, {
        action: AuditAction.USER_PROFILE_UPDATED,
        entityType: 'user',
        entityId: userId,
        actorId: userId,
        metadata: { fields: Object.keys(input) },
        client,
      });
      return toUserDto(user);
    });
  },

  async getPreferences(userId: string): Promise<UserPreferencesDto> {
    return toPreferencesDto(await prisma.userPreference.findUnique({ where: { userId } }));
  },

  async updatePreferences(
    userId: string,
    input: z.infer<typeof updatePreferencesSchema>,
  ): Promise<UserPreferencesDto> {
    if (input.defaultOrganizationId) {
      // Only organizations the user belongs to may be set as default (prevents tenant probing).
      const member = await prisma.organizationMember.findFirst({
        where: {
          userId,
          organizationId: input.defaultOrganizationId,
          organization: { deletedAt: null },
        },
      });
      if (!member) throw new NotFoundError('Organization');
    }
    return toPreferencesDto(await userRepository.upsertPreferences(prisma, userId, input));
  },

  /**
   * Self-service deactivation. Owners of organizations with other members must transfer ownership first.
   * All sessions are revoked; data is retained so the account can be reactivated by an administrator.
   */
  async deactivate(
    userId: string,
    password: string,
    reason: string | undefined,
    client: ClientInfo,
  ) {
    const user = await userRepository.findById(prisma, userId);
    if (!user) throw new NotFoundError('User');
    if (!(await verifyPassword(user.passwordHash, password))) {
      throw new BadRequestError('Password is incorrect', 'INVALID_PASSWORD', [
        { path: 'password', message: 'Password is incorrect' },
      ]);
    }
    const ownedWithMembers = await prisma.organization.findMany({
      where: { ownerId: userId, deletedAt: null, members: { some: { userId: { not: userId } } } },
      select: { name: true },
    });
    if (ownedWithMembers.length) {
      throw new ConflictError(
        `Transfer ownership of ${ownedWithMembers.map((o) => o.name).join(', ')} before deactivating your account`,
        'OWNS_ORGANIZATIONS',
      );
    }
    await prisma.$transaction(async (tx) => {
      await userRepository.update(tx, userId, { status: 'DEACTIVATED', deactivatedAt: new Date() });
      await sessionRepository.revokeAllForUser(tx, userId, 'account_deactivated');
      await auditService.record(tx, {
        action: AuditAction.USER_DEACTIVATED,
        entityType: 'user',
        entityId: userId,
        actorId: userId,
        metadata: { selfService: true, reason: reason ?? null },
        client,
      });
    });
  },
};
