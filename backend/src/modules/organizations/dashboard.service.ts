import type { DashboardDto, PlanCode, ProjectStatus } from '@keystone/shared';
import { prisma } from '@/config/prisma';
import { getEffectivePlan, getUsage } from '@/modules/billing/entitlement.service';
import { auditInclude, toAuditDto } from '@/modules/audit/audit.controller';
import { projectInclude } from '@/modules/projects/project.repository';
import { toProjectDto } from '@/modules/projects/project.service';

const STATUSES: ProjectStatus[] = ['PLANNING', 'ACTIVE', 'ON_HOLD', 'COMPLETED', 'ARCHIVED'];

/** Aggregated organization overview. All queries run in parallel and are tenant-scoped. */
export async function getDashboard(tenant: Express.TenantContext): Promise<DashboardDto> {
  const organizationId = tenant.organizationId;
  const { plan, subscription } = await getEffectivePlan(prisma, organizationId);
  const canSeeActivity = tenant.permissions.has('audit:read');

  const [members, pendingInvitations, grouped, recentProjects, recentActivity, usage] =
    await Promise.all([
      prisma.organizationMember.count({ where: { organizationId } }),
      prisma.invitation.count({
        where: { organizationId, status: 'PENDING', expiresAt: { gt: new Date() } },
      }),
      prisma.project.groupBy({
        by: ['status'],
        where: { organizationId, deletedAt: null },
        _count: { _all: true },
      }),
      prisma.project.findMany({
        where: { organizationId, deletedAt: null },
        include: projectInclude,
        orderBy: { updatedAt: 'desc' },
        take: 5,
      }),
      canSeeActivity
        ? prisma.auditLog.findMany({
            where: { organizationId },
            include: auditInclude,
            orderBy: { createdAt: 'desc' },
            take: 8,
          })
        : Promise.resolve([]),
      getUsage(prisma, organizationId, plan),
    ]);

  const projectsByStatus = Object.fromEntries(STATUSES.map((s) => [s, 0])) as Record<
    ProjectStatus,
    number
  >;
  for (const g of grouped) projectsByStatus[g.status] = g._count._all;
  const projects = Object.values(projectsByStatus).reduce((a, b) => a + b, 0);

  return {
    counts: { members, projects, activeProjects: projectsByStatus.ACTIVE, pendingInvitations },
    projectsByStatus,
    usage,
    planCode: plan.code as PlanCode,
    subscriptionStatus: subscription?.status ?? 'ACTIVE',
    recentProjects: recentProjects.map(toProjectDto),
    recentActivity: recentActivity.map(toAuditDto),
  };
}
