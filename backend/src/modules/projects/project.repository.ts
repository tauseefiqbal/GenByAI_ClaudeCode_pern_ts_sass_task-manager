import type { Prisma } from '@prisma/client';
import type { DbClient } from '@/config/prisma';
import { toSkipTake } from '@/utils/pagination';
import type { ListProjectsQuery } from './project.schemas';

export const projectInclude = {
  createdBy: { select: { id: true, firstName: true, lastName: true } },
} satisfies Prisma.ProjectInclude;

export type ProjectRow = Prisma.ProjectGetPayload<{ include: typeof projectInclude }>;

/** Every query is scoped by organizationId and excludes soft-deleted rows. */
export const projectRepository = {
  buildWhere(organizationId: string, q: Partial<ListProjectsQuery>): Prisma.ProjectWhereInput {
    return {
      organizationId,
      deletedAt: null,
      ...(q.status ? { status: q.status } : {}),
      ...(q.priority ? { priority: q.priority } : {}),
      ...(q.search
        ? {
            OR: [
              { name: { contains: q.search, mode: 'insensitive' } },
              { description: { contains: q.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
  },

  async list(db: DbClient, organizationId: string, q: ListProjectsQuery) {
    const where = this.buildWhere(organizationId, q);
    const [rows, total] = await Promise.all([
      db.project.findMany({
        where,
        include: projectInclude,
        orderBy: [{ [q.sortBy]: q.sortOrder }, { id: 'asc' }],
        ...toSkipTake(q.page, q.pageSize),
      }),
      db.project.count({ where }),
    ]);
    return { rows, total };
  },

  findInOrg(db: DbClient, organizationId: string, id: string) {
    return db.project.findFirst({
      where: { id, organizationId, deletedAt: null },
      include: projectInclude,
    });
  },

  create(db: DbClient, data: Prisma.ProjectUncheckedCreateInput) {
    return db.project.create({ data, include: projectInclude });
  },

  /** Tenant-guarded update: the organizationId condition makes cross-tenant writes impossible. */
  async updateInOrg(
    db: DbClient,
    organizationId: string,
    id: string,
    data: Prisma.ProjectUncheckedUpdateManyInput,
  ) {
    const result = await db.project.updateMany({
      where: { id, organizationId, deletedAt: null },
      data,
    });
    return result.count === 1;
  },

  listForExport(db: DbClient, organizationId: string, q: Partial<ListProjectsQuery>) {
    return db.project.findMany({
      where: this.buildWhere(organizationId, q),
      include: projectInclude,
      orderBy: { createdAt: 'desc' },
      take: 10_000,
    });
  },
};
