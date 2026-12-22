import type { Prisma } from '@prisma/client';
import type { DbClient } from '@/config/prisma';

export const invitationInclude = {
  role: { select: { key: true, name: true, level: true } },
  organization: { select: { id: true, name: true, slug: true, deletedAt: true } },
  invitedBy: { select: { id: true, firstName: true, lastName: true } },
} satisfies Prisma.InvitationInclude;

export type InvitationWithRelations = Prisma.InvitationGetPayload<{
  include: typeof invitationInclude;
}>;

export const invitationRepository = {
  create(db: DbClient, data: Prisma.InvitationUncheckedCreateInput) {
    return db.invitation.create({ data, include: invitationInclude });
  },
  findInOrg(db: DbClient, organizationId: string, id: string) {
    return db.invitation.findFirst({ where: { id, organizationId }, include: invitationInclude });
  },
  findById(db: DbClient, id: string) {
    return db.invitation.findUnique({ where: { id }, include: invitationInclude });
  },
  findByTokenHash(db: DbClient, tokenHash: string) {
    return db.invitation.findUnique({ where: { tokenHash }, include: invitationInclude });
  },
  listForOrg(db: DbClient, organizationId: string, status?: Prisma.InvitationWhereInput['status']) {
    return db.invitation.findMany({
      where: { organizationId, ...(status ? { status } : {}) },
      include: invitationInclude,
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
  },
  listPendingForEmail(db: DbClient, email: string) {
    return db.invitation.findMany({
      where: {
        email,
        status: 'PENDING',
        expiresAt: { gt: new Date() },
        organization: { deletedAt: null },
      },
      include: invitationInclude,
      orderBy: { createdAt: 'desc' },
    });
  },
  /** Conditional status transition — guards against double-processing under concurrency. */
  async transition(
    db: DbClient,
    id: string,
    from: 'PENDING',
    data: Prisma.InvitationUncheckedUpdateInput,
  ) {
    const res = await db.invitation.updateMany({ where: { id, status: from }, data });
    return res.count === 1;
  },
};
