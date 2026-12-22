import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { Lock, ScrollText } from 'lucide-react';
import type { AuditLogDto, PaginationMeta } from '@keystone/shared';
import { PageHeader } from '@/components/common/page-header';
import { DataTable, type Column } from '@/components/common/data-table';
import { EmptyState } from '@/components/common/states';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useOrgId, usePermissions } from '@/features/organizations/hooks';
import { useListParams } from '@/hooks/use-list-params';
import { api, cleanParams, unwrapPage } from '@/lib/api-client';
import { queryKeys } from '@/lib/query-keys';
import { formatDateTime } from '@/lib/utils';
import { describeAudit } from './describe';

const ENTITY_TYPES = ['organization', 'member', 'invitation', 'project', 'subscription', 'payment'];
const ALL = 'all';

export default function AuditLogPage() {
  const orgId = useOrgId();
  const { hasFeature } = usePermissions();
  const [list, setList] = useListParams({ page: '1', entityType: ALL, sortOrder: 'desc' });
  const params = {
    page: Number(list.page) || 1,
    pageSize: 25,
    entityType: list.entityType === ALL ? undefined : list.entityType,
    sortOrder: list.sortOrder,
  };
  const enabled = hasFeature('audit_log');
  const query = useQuery({
    queryKey: queryKeys.auditLogs(orgId, params),
    queryFn: () =>
      unwrapPage<AuditLogDto>(
        api.get(`/organizations/${orgId}/audit-logs`, { params: cleanParams(params) }),
      ),
    placeholderData: keepPreviousData,
    enabled,
  });

  if (!enabled) {
    return (
      <>
        <PageHeader
          title="Audit log"
          description="A tamper-evident trail of important activity in your organization."
        />
        <EmptyState
          icon={Lock}
          title="Upgrade to unlock the audit log"
          description="The audit log is available on Starter, Professional and Enterprise plans."
          action={
            <Button asChild>
              <Link to="/app/billing">View plans</Link>
            </Button>
          }
        />
      </>
    );
  }

  const columns: Column<AuditLogDto>[] = [
    {
      id: 'when',
      header: 'When',
      sortKey: 'createdAt',
      cell: (a) => (
        <time dateTime={a.createdAt} className="text-muted-foreground tabular-nums">
          {formatDateTime(a.createdAt)}
        </time>
      ),
    },
    {
      id: 'actor',
      header: 'Actor',
      cell: (a) =>
        a.actor ? (
          <div>
            <div className="font-medium">{a.actor.fullName}</div>
            <div className="text-xs text-muted-foreground">{a.actor.email}</div>
          </div>
        ) : (
          <span className="text-muted-foreground">System</span>
        ),
    },
    {
      id: 'event',
      header: 'Event',
      className: 'whitespace-normal',
      cell: (a) => (
        <div>
          <div>{describeAudit(a)}</div>
          <code className="text-xs text-muted-foreground">{a.action}</code>
        </div>
      ),
    },
    {
      id: 'entity',
      header: 'Entity',
      cell: (a) => <Badge variant="outline">{a.entityType}</Badge>,
      headerClassName: 'hidden md:table-cell',
      className: 'hidden md:table-cell',
    },
    {
      id: 'ip',
      header: 'IP address',
      cell: (a) => (
        <span className="font-mono text-xs text-muted-foreground">{a.ipAddress ?? '—'}</span>
      ),
      headerClassName: 'hidden lg:table-cell',
      className: 'hidden lg:table-cell',
    },
  ];

  return (
    <>
      <PageHeader
        title="Audit log"
        description="A trail of important activity in your organization."
      />
      <div className="mb-4">
        <Select value={list.entityType} onValueChange={(entityType) => setList({ entityType })}>
          <SelectTrigger className="w-48" aria-label="Filter by entity">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All entities</SelectItem>
            {ENTITY_TYPES.map((t) => (
              <SelectItem key={t} value={t} className="capitalize">
                {t}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <DataTable
        caption="Audit log"
        columns={columns}
        rows={query.data?.items}
        getRowId={(a) => a.id}
        isLoading={query.isFetching}
        error={query.error}
        onRetry={() => void query.refetch()}
        sort={{ sortBy: 'createdAt', sortOrder: params.sortOrder as 'asc' | 'desc' }}
        onSortChange={(_k, sortOrder) => setList({ sortOrder })}
        meta={query.data?.meta as PaginationMeta | undefined}
        onPageChange={(page) => setList({ page: String(page) })}
        empty={<EmptyState icon={ScrollText} title="No activity recorded" className="border-0" />}
      />
    </>
  );
}
