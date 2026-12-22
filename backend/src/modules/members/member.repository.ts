import type { Prisma } from '@prisma/client';
import type { DbClient } from '@/config/prisma';
import { toSkipTake } from '@/utils/pagination';
import type { ListMembersQuery } from './member.schemas';

export const memberSelect = {
  id: true,
  userId: true,
  joinedAt: true,
  role: { select: { key: true, level: true } },
  user: { select: { email: true, firstName: true, lastName: true, avatarUrl: true } },
} satisfies Prisma.OrganizationMemberSelect;

export type MemberRow = Prisma.OrganizationMemberGetPayload<{ select: typeof memberSelect }>;

export const memberRepository = {
  async list(db: DbClient, organizationId: string, q: ListMembersQuery) {
    const where: Prisma.OrganizationMemberWhereInput = {
      organizationId,
      ...(q.role ? { role: { key: q.role } } : {}),
      ...(q.search
        ? {
            user: {
              OR: [
                { email: { contains: q.search, mode: 'insensitive' } },
                { firstName: { contains: q.search, mode: 'insensitive' } },
                { lastName: { contains: q.search, mode: 'insensitive' } },
              ],
            },
          }
        : {}),
    };
    const orderBy: Prisma.OrganizationMemberOrderByWithRelationInput[] = (() => {
      switch (q.sortBy) {
        case 'name':
          return [{ user: { firstName: q.sortOrder } }, { user: { lastName: q.sortOrder } }];
        case 'email':
          return [{ user: { email: q.sortOrder } }];
        case 'role':
          return [{ role: { level: q.sortOrder } }, { joinedAt: 'asc' }];
        default:
          return [{ joinedAt: q.sortOrder }];
      }
    })();
    const [rows, total] = await Promise.all([
      db.organizationMember.findMany({
        where,
        orderBy,
        select: memberSelect,
        ...toSkipTake(q.page, q.pageSize),
      }),
      db.organizationMember.count({ where }),
    ]);
    return { rows, total };
  },

  findInOrg(db: DbClient, organizationId: string, memberId: string) {
    return db.organizationMember.findFirst({
      where: { id: memberId, organizationId },
      select: memberSelect,
    });
  },
};
