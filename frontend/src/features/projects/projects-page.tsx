import { useState } from 'react';
import { Download, FolderKanban, MoreHorizontal, Pencil, Plus, Trash2 } from 'lucide-react';
import { useSearchParams } from 'react-router';
import type { ProjectDto, ProjectPriority, ProjectStatus, SortOrder } from '@keystone/shared';
import { PageHeader } from '@/components/common/page-header';
import { DataTable, type Column } from '@/components/common/data-table';
import { DebouncedSearch } from '@/components/common/debounced-search';
import { EmptyState } from '@/components/common/states';
import { PriorityLabel, ProjectStatusBadge } from '@/components/common/badges';
import { PRIORITY_LABEL, PROJECT_STATUS_LABEL } from '@/components/common/labels';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { Can } from '@/components/common/can';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useAuthenticatedMe } from '@/features/auth/hooks';
import { useOrgId, usePermissions } from '@/features/organizations/hooks';
import { useListParams } from '@/hooks/use-list-params';
import { getErrorMessage } from '@/lib/errors';
import { formatCurrency, formatDate } from '@/lib/utils';
import { toast } from 'sonner';
import { projectsApi, type ProjectListParams } from './api';
import { useDeleteProject, useProjects } from './hooks';
import { ProjectFormDialog } from './project-form-dialog';

const ALL = 'all';

export default function ProjectsPage() {
  const orgId = useOrgId();
  const me = useAuthenticatedMe();
  const { can, hasFeature, membership } = usePermissions();
  const [list, setList] = useListParams({
    page: '1',
    search: '',
    status: ALL,
    priority: ALL,
    sortBy: 'createdAt',
    sortOrder: 'desc',
  });

  const [searchParams, setSearchParams] = useSearchParams();
  const [editing, setEditing] = useState<ProjectDto | undefined>();
  const [formOpen, setFormOpen] = useState(searchParams.get('new') === '1');
  const [exporting, setExporting] = useState(false);
  const del = useDeleteProject(orgId);

  const params: ProjectListParams = {
    page: Number(list.page) || 1,
    pageSize: 10,
    search: list.search || undefined,
    status: list.status === ALL ? undefined : (list.status as ProjectStatus),
    priority: list.priority === ALL ? undefined : (list.priority as ProjectPriority),
    sortBy: list.sortBy as ProjectListParams['sortBy'],
    sortOrder: list.sortOrder as SortOrder,
  };
  const query = useProjects(orgId, params);
  const managerOrAbove = (membership?.roleLevel ?? 0) >= 60;
  const canEdit = (p: ProjectDto) =>
    can('projects:update') && (managerOrAbove || p.createdBy?.id === me.user.id);

  const openForm = (project?: ProjectDto) => {
    setEditing(project);
    setFormOpen(true);
  };
  const closeForm = (open: boolean) => {
    setFormOpen(open);
    if (!open && searchParams.has('new')) {
      searchParams.delete('new');
      setSearchParams(searchParams, { replace: true });
    }
  };

  const exportCsv = async () => {
    setExporting(true);
    try {
      await projectsApi.exportCsv(orgId, {
        search: params.search,
        status: params.status,
        priority: params.priority,
      });
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setExporting(false);
    }
  };

  const columns: Column<ProjectDto>[] = [
    {
      id: 'name',
      header: 'Project',
      sortKey: 'name',
      className: 'max-w-[320px] whitespace-normal',
      cell: (p) => (
        <div className="min-w-0">
          <div className="truncate font-medium">{p.name}</div>
          {p.description && (
            <div className="truncate text-xs text-muted-foreground">{p.description}</div>
          )}
        </div>
      ),
    },
    {
      id: 'status',
      header: 'Status',
      sortKey: 'status',
      cell: (p) => <ProjectStatusBadge status={p.status} />,
    },
    {
      id: 'priority',
      header: 'Priority',
      sortKey: 'priority',
      cell: (p) => <PriorityLabel priority={p.priority} />,
    },
    {
      id: 'due',
      header: 'Due',
      sortKey: 'dueDate',
      cell: (p) => <span className="tabular-nums">{formatDate(p.dueDate)}</span>,
    },
    {
      id: 'budget',
      header: 'Budget',
      cell: (p) => <span className="tabular-nums">{formatCurrency(p.budgetCents)}</span>,
      headerClassName: 'hidden md:table-cell',
      className: 'hidden md:table-cell',
    },
    {
      id: 'owner',
      header: 'Created by',
      cell: (p) => p.createdBy?.fullName ?? '—',
      headerClassName: 'hidden lg:table-cell',
      className: 'hidden lg:table-cell text-muted-foreground',
    },
    {
      id: 'actions',
      header: '',
      className: 'w-12 text-right',
      cell: (p) =>
        canEdit(p) || can('projects:delete') ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${p.name}`}>
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {canEdit(p) && (
                <DropdownMenuItem onSelect={() => openForm(p)}>
                  <Pencil /> Edit
                </DropdownMenuItem>
              )}
              {can('projects:delete') && (
                <ConfirmDialog
                  trigger={
                    <DropdownMenuItem variant="destructive" onSelect={(e) => e.preventDefault()}>
                      <Trash2 /> Delete
                    </DropdownMenuItem>
                  }
                  title={`Delete “${p.name}”?`}
                  description="The project will be removed for everyone in this organization."
                  confirmLabel="Delete project"
                  destructive
                  onConfirm={() => del.mutateAsync(p.id)}
                />
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null,
    },
  ];

  const filtered = Boolean(params.search || params.status || params.priority);
  const exportAllowed = hasFeature('data_export');

  return (
    <>
      <PageHeader
        title="Projects"
        description="Plan, prioritise and track work across your organization."
        actions={
          <>
            <Can permission="projects:export">
              <Tooltip>
                <TooltipTrigger asChild>
                  <span>
                    <Button
                      variant="outline"
                      onClick={exportCsv}
                      loading={exporting}
                      disabled={!exportAllowed}
                    >
                      <Download /> Export CSV
                    </Button>
                  </span>
                </TooltipTrigger>
                {!exportAllowed && (
                  <TooltipContent>Available on Professional and Enterprise plans</TooltipContent>
                )}
              </Tooltip>
            </Can>
            <Can permission="projects:create">
              <Button onClick={() => openForm()}>
                <Plus /> New project
              </Button>
            </Can>
          </>
        }
      />
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <DebouncedSearch
          value={list.search}
          onSearch={(v) => setList({ search: v })}
          placeholder="Search projects…"
          label="Search projects"
        />
        <div className="flex gap-2">
          <Select value={list.status} onValueChange={(v) => setList({ status: v })}>
            <SelectTrigger className="w-40" aria-label="Filter by status">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All statuses</SelectItem>
              {(Object.keys(PROJECT_STATUS_LABEL) as ProjectStatus[]).map((s) => (
                <SelectItem key={s} value={s}>
                  {PROJECT_STATUS_LABEL[s]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={list.priority} onValueChange={(v) => setList({ priority: v })}>
            <SelectTrigger className="w-40" aria-label="Filter by priority">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All priorities</SelectItem>
              {(Object.keys(PRIORITY_LABEL) as ProjectPriority[]).map((p) => (
                <SelectItem key={p} value={p}>
                  {PRIORITY_LABEL[p]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      <DataTable
        caption="Projects"
        columns={columns}
        rows={query.data?.items}
        getRowId={(p) => p.id}
        isLoading={query.isFetching}
        error={query.error}
        onRetry={() => void query.refetch()}
        sort={{ sortBy: params.sortBy, sortOrder: params.sortOrder }}
        onSortChange={(sortBy, sortOrder) => setList({ sortBy, sortOrder })}
        meta={query.data?.meta}
        onPageChange={(page) => setList({ page: String(page) })}
        empty={
          filtered ? (
            <EmptyState
              title="No matching projects"
              description="Try a different search or clear the filters."
              action={
                <Button
                  variant="outline"
                  onClick={() => setList({ search: '', status: ALL, priority: ALL })}
                >
                  Clear filters
                </Button>
              }
              className="border-0"
            />
          ) : (
            <EmptyState
              icon={FolderKanban}
              title="No projects yet"
              description="Create your first project to start tracking work."
              action={
                can('projects:create') ? (
                  <Button onClick={() => openForm()}>
                    <Plus /> New project
                  </Button>
                ) : undefined
              }
              className="border-0"
            />
          )
        }
      />
      <ProjectFormDialog orgId={orgId} open={formOpen} onOpenChange={closeForm} project={editing} />
    </>
  );
}
