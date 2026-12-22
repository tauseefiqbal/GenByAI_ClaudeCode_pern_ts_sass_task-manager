import type { User, UserPreference } from '@prisma/client';
import type { UserDto, UserPreferencesDto } from '@keystone/shared';
import { fullName } from '@/utils/strings';

/** Explicit allow-list mapping — password hashes and security counters never leave the server. */
export function toUserDto(user: User): UserDto {
  return {
    id: user.id,
    email: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
    fullName: fullName(user),
    avatarUrl: user.avatarUrl,
    jobTitle: user.jobTitle,
    platformRole: user.platformRole,
    status: user.status,
    emailVerified: user.emailVerifiedAt !== null,
    lastLoginAt: user.lastLoginAt?.toISOString() ?? null,
    createdAt: user.createdAt.toISOString(),
  };
}

export function toPreferencesDto(pref: UserPreference | null): UserPreferencesDto {
  return {
    theme: pref?.theme ?? 'SYSTEM',
    locale: pref?.locale ?? 'en',
    timezone: pref?.timezone ?? 'UTC',
    emailNotifications: pref?.emailNotifications ?? true,
    productUpdates: pref?.productUpdates ?? false,
    defaultOrganizationId: pref?.defaultOrganizationId ?? null,
  };
}
