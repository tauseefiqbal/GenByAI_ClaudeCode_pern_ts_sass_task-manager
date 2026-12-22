import { MailX, RefreshCw, Trash2, Users } from 'lucide-react';
import {
  ASSIGNABLE_ROLES,
  ORG_ROLES,
  ROLE_LABELS,
  ROLE_LEVELS,
  type MemberDto,
  type OrgRole,
  type SortOrder,
} from '@keystone/shared';
import { PageHeader } from '@/components/common/page-header';
import { DataTable, type Column } from '@/components/common/data-table';
import { DebouncedSearch } from '@/components/common/debounced-search';
import { RoleBadge } from '@/components/common/badges';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { EmptyState, ErrorState, TableSkeleton } from '@/components/common/states';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAuthenticatedMe } from '@/features/auth/hooks';
import { useOrgId, usePermissions } from '@/features/organizations/hooks';
import { useListParams } from '@/hooks/use-list-params';
import { formatDate, formatRelative, initials } from '@/lib/utils';
import type { MemberListParams } from './api';
import {
  useMembers,
  useOrgInvitations,
  useRemoveMember,
  useResendInvitation,
  useRevokeInvitation,
  useUpdateMemberRole,
} from './hooks';
import { InviteMemberDialog } from './invite-member-dialog';

const ALL = 'all';

function InvitationsPanel({ orgId, canInvite }: { orgId: string; canInvite: boolean }) {
  const { data, isPending, error, refetch } = useOrgInvitations(orgId);
  const revoke = useRevokeInvitation(orgId);
  const resend = useResendInvitation(orgId);
  if (error) return <ErrorState error={error} onRetry={() => void refetch()} />;
  if (isPending)
    return (
      <Card className="py-0">
        <TableSkeleton rows={3} columns={3} />
      </Card>
    );
  if (data.length === 0)
    return (
      <EmptyState
        icon={MailX}
        title="No pending invitations"
        description="Invitations you send will appear here until they are accepted."
      />
    );
  return (
    <Card className="divide-y py-0">
      {data.map((inv) => (
        <div
          key={inv.id}
          className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="truncate font-medium">{inv.email}</span>
              <RoleBadge role={inv.role} />
            </div>
            <div className="text-xs text-muted-foreground">
              Invited {formatRelative(inv.createdAt)}
              {inv.invitedBy && ` by ${inv.invitedBy.fullName}`} · Expires{' '}
              {formatDate(inv.expiresAt)}
            </div>
          </div>
          {canInvite && (
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                loading={resend.isPending && resend.variables === inv.id}
                onClick={() => resend.mutate(inv.id)}
              >
                <RefreshCw /> Resend
              </Button>
              <ConfirmDialog
                trigger={
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-destructive hover:text-destructive"
                  >
                    <Trash2 /> Revoke
                  </Button>
                }
                title="Revoke invitation?"
                description={`${inv.email} will no longer be able to join with this link.`}
                confirmLabel="Revoke"
                destructive
                onConfirm={() => revoke.mutateAsync(inv.id)}
              />
            </div>
          )}
        </div>
      ))}
    </Card>
  );
}

export default function MembersPage() {
  const orgId = useOrgId();
  const me = useAuthenticatedMe();
  const { can, membership } = usePermissions();
  const actorLevel = membership?.roleLevel ?? 0;
  const [list, setList] = useListParams({
    page: '1',
    search: '',
    role: ALL,
    sortBy: 'joinedAt',
    sortOrder: 'asc',
    tab: 'members',
  });
  const params: MemberListParams = {
    page: Number(list.page) || 1,
    pageSize: 15,
    search: list.search || undefined,
    role: list.role === ALL ? undefined : (list.role as OrgRole),
    sortBy: list.sortBy as MemberListParams['sortBy'],
    sortOrder: list.sortOrder as SortOrder,
  };
  const query = useMembers(orgId, params);
  const updateRole = useUpdateMemberRole(orgId);
  const remove = useRemoveMember(orgId);
  const invitations = useOrgInvitations(orgId, can('members:read'));

  const manageable = (m: MemberDto) =>
    m.userId !== me.user.id && !m.isOwner && ROLE_LEVELS[m.role] < actorLevel;
  const assignable = ASSIGNABLE_ROLES.filter((r) => ROLE_LEVELS[r] < actorLevel);

  const columns: Column<MemberDto>[] = [
    {
      id: 'name',
      header: 'Member',
      sortKey: 'name',
      cell: (m) => (
        <div className="flex items-center gap-3">
          <Avatar className="size-9">
            {m.avatarUrl && <AvatarImage src={m.avatarUrl} alt="" />}
            <AvatarFallback>{initials(m.fullName)}</AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <div className="flex items-center gap-2 font-medium">
              <span className="truncate">{m.fullName}</span>
              {m.userId === me.user.id && <Badge variant="outline">You</Badge>}
            </div>
            <div className="truncate text-xs text-muted-foreground">{m.email}</div>
          </div>
        </div>
      ),
    },
    {
      id: 'role',
      header: 'Role',
      sortKey: 'role',
      cell: (m) =>
        can('members:update') && manageable(m) ? (
          <Select
            value={m.role}
            onValueChange={(role) => updateRole.mutate({ memberId: m.id, role: role as OrgRole })}
          >
            <SelectTrigger size="sm" className="w-32" aria-label={`Role for ${m.fullName}`}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {assignable.map((r) => (
                <SelectItem key={r} value={r}>
                  {ROLE_LABELS[r]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : (
          <RoleBadge role={m.role} />
        ),
    },
    {
      id: 'joined',
      header: 'Joined',
      sortKey: 'joinedAt',
      cell: (m) => formatDate(m.joinedAt),
      headerClassName: 'hidden sm:table-cell',
      className: 'hidden sm:table-cell text-muted-foreground',
    },
    {
      id: 'actions',
      header: '',
      className: 'w-12 text-right',
      cell: (m) =>
        can('members:remove') && manageable(m) ? (
          <ConfirmDialog
            trigger={
              <Button variant="ghost" size="icon-sm" aria-label={`Remove ${m.fullName}`}>
                <Trash2 className="text-destructive" />
              </Button>
            }
            title={`Remove ${m.fullName}?`}
            description="They will immediately lose access to this organization's data."
            confirmLabel="Remove member"
            destructive
            onConfirm={() => remove.mutateAsync(m.id)}
          />
        ) : null,
    },
  ];

  const pendingCount = invitations.data?.length ?? 0;
  return (
    <>
      <PageHeader
        title="Members"
        description="Manage who has access to this organization and what they can do."
        actions={
          can('members:invite') ? (
            <InviteMemberDialog
              orgId={orgId}
              actorLevel={actorLevel}
              disabledReason={
                me.user.emailVerified ? undefined : 'Verify your email to invite members'
              }
            />
          ) : null
        }
      />
      <Tabs value={list.tab} onValueChange={(tab) => setList({ tab })}>
        <TabsList>
          <TabsTrigger value="members">
            <Users className="size-4" /> Members{' '}
            {query.data && (
              <span className="text-muted-foreground tabular-nums">{query.data.meta.total}</span>
            )}
          </TabsTrigger>
          <TabsTrigger value="invitations">
            Pending invitations{' '}
            {pendingCount > 0 && (
              <span className="text-muted-foreground tabular-nums">{pendingCount}</span>
            )}
          </TabsTrigger>
        </TabsList>
        <TabsContent value="members" className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row">
            <DebouncedSearch
              value={list.search}
              onSearch={(v) => setList({ search: v })}
              placeholder="Search by name or email…"
              label="Search members"
            />
            <Select value={list.role} onValueChange={(role) => setList({ role })}>
              <SelectTrigger className="w-40" aria-label="Filter by role">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>All roles</SelectItem>
                {ORG_ROLES.map((r) => (
                  <SelectItem key={r} value={r}>
                    {ROLE_LABELS[r]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <DataTable
            caption="Members"
            columns={columns}
            rows={query.data?.items}
            getRowId={(m) => m.id}
            isLoading={query.isFetching}
            error={query.error}
            onRetry={() => void query.refetch()}
            sort={{ sortBy: params.sortBy, sortOrder: params.sortOrder }}
            onSortChange={(sortBy, sortOrder) => setList({ sortBy, sortOrder })}
            meta={query.data?.meta}
            onPageChange={(page) => setList({ page: String(page) })}
            empty={
              <EmptyState
                icon={Users}
                title="No members match"
                description="Try a different search or role filter."
                className="border-0"
              />
            }
          />
        </TabsContent>
        <TabsContent value="invitations">
          <InvitationsPanel orgId={orgId} canInvite={can('members:invite')} />
        </TabsContent>
      </Tabs>
    </>
  );
}
