import type { ProjectDto } from '@keystone/shared';
import { prisma } from '@/config/prisma';
import { ForbiddenError, NotFoundError } from '@/errors/AppError';
import { buildPaginationMeta } from '@/utils/pagination';
import { csvCell, fullName } from '@/utils/strings';
import type { ClientInfo } from '@/utils/request';
import { AuditAction, auditService } from '@/modules/audit/audit.service';
import { assertWithinLimit } from '@/modules/billing/entitlement.service';
import { projectRepository, type ProjectRow } from './project.repository';
import type { CreateProjectInput, ListProjectsQuery, UpdateProjectInput } from './project.schemas';

const MANAGER_LEVEL = 60;
const toDate = (v: string | null | undefined) =>
  v === undefined ? undefined : v === null ? null : new Date(`${v}T00:00:00Z`);
const dateString = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);

export function toProjectDto(p: ProjectRow): ProjectDto {
  return {
    id: p.id,
    organizationId: p.organizationId,
    name: p.name,
    description: p.description,
    status: p.status,
    priority: p.priority,
    startDate: dateString(p.startDate),
    dueDate: dateString(p.dueDate),
    budgetCents: p.budgetCents,
    createdBy: p.createdBy ? { id: p.createdBy.id, fullName: fullName(p.createdBy) } : null,
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
  };
}

/** Members below MANAGER may only modify projects they created (resource-level authorization). */
function assertCanModify(tenant: Express.TenantContext, actorId: string, project: ProjectRow) {
  if (tenant.roleLevel < MANAGER_LEVEL && project.createdById !== actorId) {
    throw new ForbiddenError('You can only edit projects you created');
  }
}

export const projectService = {
  async list(tenant: Express.TenantContext, q: ListProjectsQuery) {
    const { rows, total } = await projectRepository.list(prisma, tenant.organizationId, q);
    return { items: rows.map(toProjectDto), meta: buildPaginationMeta(q.page, q.pageSize, total) };
  },

  async get(tenant: Express.TenantContext, id: string) {
    const project = await projectRepository.findInOrg(prisma, tenant.organizationId, id);
    if (!project) throw new NotFoundError('Project');
    return toProjectDto(project);
  },

  async create(
    tenant: Express.TenantContext,
    actorId: string,
    input: CreateProjectInput,
    client: ClientInfo,
  ) {
    await assertWithinLimit(prisma, tenant.organizationId, 'projects');
    return prisma.$transaction(async (tx) => {
      const project = await projectRepository.create(tx, {
        organizationId: tenant.organizationId,
        createdById: actorId,
        name: input.name,
        description: input.description ?? null,
        status: input.status,
        priority: input.priority,
        startDate: toDate(input.startDate),
        dueDate: toDate(input.dueDate),
        budgetCents: input.budgetCents ?? null,
      });
      await auditService.record(tx, {
        action: AuditAction.PROJECT_CREATED,
        entityType: 'project',
        entityId: project.id,
        organizationId: tenant.organizationId,
        actorId,
        metadata: { name: project.name },
        client,
      });
      return toProjectDto(project);
    });
  },

  async update(
    tenant: Express.TenantContext,
    actorId: string,
    id: string,
    input: UpdateProjectInput,
    client: ClientInfo,
  ) {
    const existing = await projectRepository.findInOrg(prisma, tenant.organizationId, id);
    if (!existing) throw new NotFoundError('Project');
    assertCanModify(tenant, actorId, existing);
    return prisma.$transaction(async (tx) => {
      const ok = await projectRepository.updateInOrg(tx, tenant.organizationId, id, {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
        ...(input.priority !== undefined ? { priority: input.priority } : {}),
        ...(input.startDate !== undefined ? { startDate: toDate(input.startDate) } : {}),
        ...(input.dueDate !== undefined ? { dueDate: toDate(input.dueDate) } : {}),
        ...(input.budgetCents !== undefined ? { budgetCents: input.budgetCents } : {}),
      });
      if (!ok) throw new NotFoundError('Project');
      await auditService.record(tx, {
        action: AuditAction.PROJECT_UPDATED,
        entityType: 'project',
        entityId: id,
        organizationId: tenant.organizationId,
        actorId,
        metadata: { changes: Object.keys(input) },
        client,
      });
      return toProjectDto((await projectRepository.findInOrg(tx, tenant.organizationId, id))!);
    });
  },

  async remove(tenant: Express.TenantContext, actorId: string, id: string, client: ClientInfo) {
    const existing = await projectRepository.findInOrg(prisma, tenant.organizationId, id);
    if (!existing) throw new NotFoundError('Project');
    await prisma.$transaction(async (tx) => {
      const ok = await projectRepository.updateInOrg(tx, tenant.organizationId, id, {
        deletedAt: new Date(),
      });
      if (!ok) throw new NotFoundError('Project');
      await auditService.record(tx, {
        action: AuditAction.PROJECT_DELETED,
        entityType: 'project',
        entityId: id,
        organizationId: tenant.organizationId,
        actorId,
        metadata: { name: existing.name },
        client,
      });
    });
  },

  async exportCsv(
    tenant: Express.TenantContext,
    actorId: string,
    q: Partial<ListProjectsQuery>,
    client: ClientInfo,
  ) {
    const rows = await projectRepository.listForExport(prisma, tenant.organizationId, q);
    const header = [
      'id',
      'name',
      'status',
      'priority',
      'start_date',
      'due_date',
      'budget',
      'created_by',
      'created_at',
    ];
    const lines = rows.map((p) =>
      [
        p.id,
        p.name,
        p.status,
        p.priority,
        dateString(p.startDate),
        dateString(p.dueDate),
        p.budgetCents === null ? '' : (p.budgetCents / 100).toFixed(2),
        p.createdBy ? fullName(p.createdBy) : '',
        p.createdAt,
      ]
        .map(csvCell)
        .join(','),
    );
    await auditService.recordSafe({
      action: AuditAction.PROJECT_EXPORTED,
      entityType: 'project',
      organizationId: tenant.organizationId,
      actorId,
      metadata: { count: rows.length },
      client,
    });
    return [header.join(','), ...lines].join('\r\n');
  },
};
