import type { Prisma } from '@prisma/client';
import type { DbClient } from '@/config/prisma';

export const organizationRepository = {
  findActiveById(db: DbClient, id: string) {
    return db.organization.findFirst({ where: { id, deletedAt: null } });
  },
  slugExists(db: DbClient, slug: string, excludeId?: string) {
    return db.organization
      .count({ where: { slug, ...(excludeId ? { id: { not: excludeId } } : {}) } })
      .then((n) => n > 0);
  },
  create(db: DbClient, data: Prisma.OrganizationUncheckedCreateInput) {
    return db.organization.create({ data });
  },
  update(db: DbClient, id: string, data: Prisma.OrganizationUncheckedUpdateInput) {
    return db.organization.update({ where: { id }, data });
  },
  findRoleByKey(db: DbClient, key: string) {
    return db.role.findUnique({ where: { key } });
  },
  findMembership(db: DbClient, organizationId: string, userId: string) {
    return db.organizationMember.findUnique({
      where: { organizationId_userId: { organizationId, userId } },
      include: { role: true },
    });
  },
  createMembership(db: DbClient, data: Prisma.OrganizationMemberUncheckedCreateInput) {
    return db.organizationMember.create({ data });
  },
};
