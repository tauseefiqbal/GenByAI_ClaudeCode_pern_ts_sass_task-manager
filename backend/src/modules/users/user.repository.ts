import type { Prisma } from '@prisma/client';
import type { DbClient } from '@/config/prisma';

export const userRepository = {
  findById(db: DbClient, id: string) {
    return db.user.findUnique({ where: { id } });
  },

  findByEmail(db: DbClient, email: string) {
    return db.user.findUnique({ where: { email } });
  },

  create(db: DbClient, data: Prisma.UserCreateInput) {
    return db.user.create({ data });
  },

  update(db: DbClient, id: string, data: Prisma.UserUpdateInput) {
    return db.user.update({ where: { id }, data });
  },

  findWithPreferences(db: DbClient, id: string) {
    return db.user.findUnique({ where: { id }, include: { preferences: true } });
  },

  upsertPreferences(db: DbClient, userId: string, data: Prisma.UserPreferenceUncheckedUpdateInput) {
    return db.userPreference.upsert({
      where: { userId },
      create: { userId, ...(data as Omit<Prisma.UserPreferenceUncheckedCreateInput, 'userId'>) },
      update: data,
    });
  },

  /** Active memberships of a user with organization + plan, for the account switcher. */
  listMemberships(db: DbClient, userId: string) {
    return db.organizationMember.findMany({
      where: { userId, organization: { deletedAt: null } },
      orderBy: { joinedAt: 'asc' },
      select: {
        role: { select: { key: true } },
        organization: {
          select: {
            id: true,
            name: true,
            slug: true,
            subscription: { select: { status: true, plan: { select: { code: true } } } },
          },
        },
      },
    });
  },
};
