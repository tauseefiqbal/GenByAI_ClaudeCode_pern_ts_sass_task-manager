import { Link } from 'react-router';
import { Activity, ArrowRight, FolderKanban, MailPlus, Users, Zap } from 'lucide-react';
import type { ProjectStatus } from '@keystone/shared';
import { PageHeader } from '@/components/common/page-header';
import { ProjectStatusBadge, SubscriptionStatusBadge } from '@/components/common/badges';
import { PROJECT_STATUS_LABEL } from '@/components/common/labels';
import { EmptyState, ErrorState } from '@/components/common/states';
import { UsageMeter } from '@/components/common/usage-meter';
import { Can } from '@/components/common/can';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuthenticatedMe } from '@/features/auth/hooks';
import { useDashboard, useOrgId } from '@/features/organizations/hooks';
import { describeAudit } from '@/features/audit/describe';
import { formatDate, formatRelative } from '@/lib/utils';

const STATUS_COLORS: Record<ProjectStatus, string> = {
  PLANNING: 'bg-chart-5',
  ACTIVE: 'bg-chart-2',
  ON_HOLD: 'bg-chart-3',
  COMPLETED: 'bg-chart-1',
  ARCHIVED: 'bg-muted-foreground/40',
};

function StatCard({
  label,
  value,
  icon: Icon,
  hint,
}: {
  label: string;
  value: number | string;
  icon: typeof Users;
  hint?: string;
}) {
  return (
    <Card className="gap-3">
      <CardHeader className="flex flex-row items-center justify-between">
        <CardDescription className="font-medium">{label}</CardDescription>
        <Icon className="size-4 text-muted-foreground" aria-hidden />
      </CardHeader>
      <CardContent>
        <div className="text-3xl font-semibold tracking-tight tabular-nums">{value}</div>
        {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
      </CardContent>
    </Card>
  );
}

export default function DashboardPage() {
  const orgId = useOrgId();
  const me = useAuthenticatedMe();
  const { data, isPending, error, refetch } = useDashboard(orgId);
  const greeting =
    new Date().getHours() < 12
      ? 'Good morning'
      : new Date().getHours() < 18
        ? 'Good afternoon'
        : 'Good evening';

  return (
    <>
      <PageHeader
        title="Dashboard"
        description={`${greeting}, ${me.user.firstName}. Here's what's happening across your organization.`}
        actions={
          <Can permission="projects:create">
            <Button asChild>
              <Link to="/app/projects?new=1">
                <FolderKanban /> New project
              </Link>
            </Button>
          </Can>
        }
      />
      {error ? (
        <ErrorState error={error} onRetry={() => void refetch()} />
      ) : isPending ? (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-32" />
            ))}
          </div>
          <div className="grid gap-4 lg:grid-cols-3">
            <Skeleton className="h-72 lg:col-span-2" />
            <Skeleton className="h-72" />
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label="Projects"
              value={data.counts.projects}
              icon={FolderKanban}
              hint={`${data.counts.activeProjects} active`}
            />
            <StatCard label="Active projects" value={data.counts.activeProjects} icon={Zap} />
            <StatCard label="Members" value={data.counts.members} icon={Users} />
            <StatCard
              label="Pending invitations"
              value={data.counts.pendingInvitations}
              icon={MailPlus}
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle>Project portfolio</CardTitle>
                <CardDescription>Distribution of projects by status</CardDescription>
                <CardAction>
                  <Button variant="ghost" size="sm" asChild>
                    <Link to="/app/projects">
                      View all <ArrowRight />
                    </Link>
                  </Button>
                </CardAction>
              </CardHeader>
              <CardContent className="space-y-5">
                {data.counts.projects === 0 ? (
                  <EmptyState
                    icon={FolderKanban}
                    title="No projects yet"
                    description="Create your first project to see your portfolio here."
                    className="py-8"
                  />
                ) : (
                  <>
                    <div
                      className="flex h-3 overflow-hidden rounded-full bg-muted"
                      role="img"
                      aria-label="Projects by status"
                    >
                      {(Object.keys(data.projectsByStatus) as ProjectStatus[]).map((s) =>
                        data.projectsByStatus[s] ? (
                          <div
                            key={s}
                            className={STATUS_COLORS[s]}
                            style={{
                              width: `${(data.projectsByStatus[s] / data.counts.projects) * 100}%`,
                            }}
                          />
                        ) : null,
                      )}
                    </div>
                    <dl className="grid grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-3 2xl:grid-cols-5">
                      {(Object.keys(data.projectsByStatus) as ProjectStatus[]).map((s) => (
                        <div key={s} className="flex items-center gap-2 text-sm">
                          <span className={`size-2.5 rounded-sm ${STATUS_COLORS[s]}`} aria-hidden />
                          <dt className="text-muted-foreground">{PROJECT_STATUS_LABEL[s]}</dt>
                          <dd className="ml-auto font-medium tabular-nums">
                            {data.projectsByStatus[s]}
                          </dd>
                        </div>
                      ))}
                    </dl>
                    <div className="divide-y rounded-lg border">
                      {data.recentProjects.map((p) => (
                        <div
                          key={p.id}
                          className="flex items-center justify-between gap-3 px-4 py-3"
                        >
                          <div className="min-w-0">
                            <div className="truncate text-sm font-medium">{p.name}</div>
                            <div className="text-xs text-muted-foreground">
                              Due {formatDate(p.dueDate)} · Updated {formatRelative(p.updatedAt)}
                            </div>
                          </div>
                          <ProjectStatusBadge status={p.status} />
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </CardContent>
            </Card>

            <div className="space-y-4">
              <Card>
                <CardHeader>
                  <CardTitle>Plan usage</CardTitle>
                  <CardDescription className="flex items-center gap-2">
                    {data.planCode.charAt(0) + data.planCode.slice(1).toLowerCase()} plan{' '}
                    <SubscriptionStatusBadge status={data.subscriptionStatus} />
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  {data.usage.map((u) => (
                    <UsageMeter key={u.metric} item={u} />
                  ))}
                  <Can permission="billing:read">
                    <Button variant="outline" size="sm" className="w-full" asChild>
                      <Link to="/app/billing">Manage plan</Link>
                    </Button>
                  </Can>
                </CardContent>
              </Card>
              <Can permission="audit:read">
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Activity className="size-4" /> Recent activity
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    {data.recentActivity.length === 0 ? (
                      <p className="text-sm text-muted-foreground">No activity yet.</p>
                    ) : (
                      <ol className="space-y-3">
                        {data.recentActivity.slice(0, 6).map((a) => (
                          <li key={a.id} className="text-sm">
                            <span className="font-medium">{a.actor?.fullName ?? 'System'}</span>{' '}
                            <span className="text-muted-foreground">{describeAudit(a)}</span>
                            <div className="text-xs text-muted-foreground">
                              {formatRelative(a.createdAt)}
                            </div>
                          </li>
                        ))}
                      </ol>
                    )}
                  </CardContent>
                </Card>
              </Can>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
