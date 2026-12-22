import { useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, FolderKanban, UserCheck, Users } from 'lucide-react';
import { toast } from 'sonner';
import {
  PERMISSIONS,
  PERMISSION_KEYS,
  ROLE_LABELS,
  type PaginationMeta,
  type Permission,
  type RoleDto,
  type UserDto,
} from '@keystone/shared';
import { PageHeader } from '@/components/common/page-header';
import { DataTable, type Column } from '@/components/common/data-table';
import { DebouncedSearch } from '@/components/common/debounced-search';
import { ErrorState } from '@/components/common/states';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAuthenticatedMe } from '@/features/auth/hooks';
import { api, unwrap, unwrapPage } from '@/lib/api-client';
import { queryKeys } from '@/lib/query-keys';
import { formatDate, formatRelative } from '@/lib/utils';

interface AdminOrg {
  id: string;
  name: string;
  slug: string;
  createdAt: string;
  owner: { fullName: string; email: string };
  planCode: string;
  subscriptionStatus: string | null;
  memberCount: number;
  projectCount: number;
}

function Stats() {
  const { data, error } = useQuery({
    queryKey: queryKeys.admin('stats'),
    queryFn: () =>
      unwrap<{ users: number; activeUsers: number; organizations: number; projects: number }>(
        api.get('/admin/stats'),
      ),
  });
  if (error) return <ErrorState error={error} />;
  const items = [
    { label: 'Users', value: data?.users, icon: Users },
    { label: 'Active users', value: data?.activeUsers, icon: UserCheck },
    { label: 'Organizations', value: data?.organizations, icon: Building2 },
    { label: 'Projects', value: data?.projects, icon: FolderKanban },
  ];
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {items.map((i) => (
        <Card key={i.label} className="gap-2">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardDescription>{i.label}</CardDescription>
            <i.icon className="size-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            {data ? (
              <div className="text-3xl font-semibold tabular-nums">{i.value}</div>
            ) : (
              <Skeleton className="h-9 w-16" />
            )}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

function UsersTab() {
  const me = useAuthenticatedMe();
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const params = { page, pageSize: 15, search: search || undefined };
  const query = useQuery({
    queryKey: queryKeys.admin('users', params),
    queryFn: () => unwrapPage<UserDto>(api.get('/admin/users', { params })),
    placeholderData: keepPreviousData,
  });
  const setStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'ACTIVE' | 'DEACTIVATED' }) =>
      unwrap<UserDto>(api.patch(`/admin/users/${id}/status`, { status })),
    onSuccess: () => {
      toast.success('User updated');
      return qc.invalidateQueries({ queryKey: ['admin'] });
    },
  });
  const columns: Column<UserDto>[] = [
    {
      id: 'user',
      header: 'User',
      cell: (u) => (
        <div>
          <div className="font-medium">
            {u.fullName}{' '}
            {u.platformRole === 'SUPER_ADMIN' && <Badge className="ml-1">Super admin</Badge>}
          </div>
          <div className="text-xs text-muted-foreground">{u.email}</div>
        </div>
      ),
    },
    {
      id: 'verified',
      header: 'Email',
      cell: (u) =>
        u.emailVerified ? (
          <Badge variant="success">Verified</Badge>
        ) : (
          <Badge variant="warning">Unverified</Badge>
        ),
    },
    {
      id: 'last',
      header: 'Last sign-in',
      cell: (u) => (u.lastLoginAt ? formatRelative(u.lastLoginAt) : 'Never'),
      className: 'text-muted-foreground',
    },
    {
      id: 'created',
      header: 'Joined',
      cell: (u) => formatDate(u.createdAt),
      className: 'text-muted-foreground',
      headerClassName: 'hidden md:table-cell',
    },
    {
      id: 'status',
      header: 'Active',
      cell: (u) => (
        <Switch
          aria-label={`Active status for ${u.email}`}
          checked={u.status === 'ACTIVE'}
          disabled={u.id === me.user.id || setStatus.isPending}
          onCheckedChange={(on) =>
            setStatus.mutate({ id: u.id, status: on ? 'ACTIVE' : 'DEACTIVATED' })
          }
        />
      ),
    },
  ];
  return (
    <div className="space-y-4">
      <DebouncedSearch
        value={search}
        onSearch={(v) => {
          setSearch(v);
          setPage(1);
        }}
        placeholder="Search users…"
        label="Search users"
      />
      <DataTable
        caption="Users"
        columns={columns}
        rows={query.data?.items}
        getRowId={(u) => u.id}
        isLoading={query.isFetching}
        error={query.error}
        meta={query.data?.meta as PaginationMeta | undefined}
        onPageChange={setPage}
      />
    </div>
  );
}

function OrganizationsTab() {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const params = { page, pageSize: 15, search: search || undefined };
  const query = useQuery({
    queryKey: queryKeys.admin('orgs', params),
    queryFn: () => unwrapPage<AdminOrg>(api.get('/admin/organizations', { params })),
    placeholderData: keepPreviousData,
  });
  const columns: Column<AdminOrg>[] = [
    {
      id: 'org',
      header: 'Organization',
      cell: (o) => (
        <div>
          <div className="font-medium">{o.name}</div>
          <div className="text-xs text-muted-foreground">{o.slug}</div>
        </div>
      ),
    },
    {
      id: 'owner',
      header: 'Owner',
      cell: (o) => (
        <div>
          <div>{o.owner.fullName}</div>
          <div className="text-xs text-muted-foreground">{o.owner.email}</div>
        </div>
      ),
    },
    { id: 'plan', header: 'Plan', cell: (o) => <Badge variant="outline">{o.planCode}</Badge> },
    { id: 'members', header: 'Members', cell: (o) => o.memberCount, className: 'tabular-nums' },
    { id: 'projects', header: 'Projects', cell: (o) => o.projectCount, className: 'tabular-nums' },
    {
      id: 'created',
      header: 'Created',
      cell: (o) => formatDate(o.createdAt),
      className: 'text-muted-foreground',
    },
  ];
  return (
    <div className="space-y-4">
      <DebouncedSearch
        value={search}
        onSearch={(v) => {
          setSearch(v);
          setPage(1);
        }}
        placeholder="Search organizations…"
        label="Search organizations"
      />
      <DataTable
        caption="Organizations"
        columns={columns}
        rows={query.data?.items}
        getRowId={(o) => o.id}
        isLoading={query.isFetching}
        error={query.error}
        meta={query.data?.meta as PaginationMeta | undefined}
        onPageChange={setPage}
      />
    </div>
  );
}

/** Configurable role → permission matrix (applies platform-wide). */
function PermissionsTab() {
  const qc = useQueryClient();
  const {
    data: roles,
    error,
    isPending,
  } = useQuery({ queryKey: queryKeys.roles, queryFn: () => unwrap<RoleDto[]>(api.get('/roles')) });
  const update = useMutation({
    mutationFn: ({ role, permissions }: { role: RoleDto; permissions: Permission[] }) =>
      unwrap<RoleDto>(api.put(`/admin/roles/${role.id}/permissions`, { permissions })),
    onSuccess: () => {
      toast.success('Permissions updated');
      return Promise.all([
        qc.invalidateQueries({ queryKey: queryKeys.roles }),
        qc.invalidateQueries({ queryKey: ['org'] }),
      ]);
    },
  });
  if (error) return <ErrorState error={error} />;
  if (isPending) return <Skeleton className="h-96" />;
  const toggle = (role: RoleDto, p: Permission) =>
    update.mutate({
      role,
      permissions: role.permissions.includes(p)
        ? role.permissions.filter((x) => x !== p)
        : [...role.permissions, p],
    });
  return (
    <Card className="gap-0 overflow-hidden py-0">
      <CardHeader className="py-5">
        <CardTitle>Role permissions</CardTitle>
        <CardDescription>
          Changes apply to every organization immediately. Some Owner permissions are locked to
          prevent lock-out.
        </CardDescription>
      </CardHeader>
      <Table aria-label="Role permission matrix">
        <TableHeader>
          <TableRow>
            <TableHead>Permission</TableHead>
            {roles.map((r) => (
              <TableHead key={r.id} className="text-center">
                {ROLE_LABELS[r.key]}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {PERMISSION_KEYS.map((p) => (
            <TableRow key={p}>
              <TableCell>
                <div className="font-mono text-xs">{p}</div>
                <div className="text-xs text-muted-foreground">{PERMISSIONS[p].description}</div>
              </TableCell>
              {roles.map((r) => (
                <TableCell key={r.id} className="text-center">
                  <Switch
                    aria-label={`${p} for ${r.name}`}
                    checked={r.permissions.includes(p)}
                    disabled={update.isPending}
                    onCheckedChange={() => toggle(r, p)}
                  />
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Card>
  );
}

export default function AdminPage() {
  return (
    <>
      <PageHeader
        title="Platform administration"
        description="Operate the Keystone platform across all tenants. All actions are audited."
        actions={
          <Button variant="outline" disabled>
            Super admin
          </Button>
        }
      />
      <div className="space-y-6">
        <Stats />
        <Tabs defaultValue="users">
          <TabsList>
            <TabsTrigger value="users">Users</TabsTrigger>
            <TabsTrigger value="orgs">Organizations</TabsTrigger>
            <TabsTrigger value="permissions">Permissions</TabsTrigger>
          </TabsList>
          <TabsContent value="users">
            <UsersTab />
          </TabsContent>
          <TabsContent value="orgs">
            <OrganizationsTab />
          </TabsContent>
          <TabsContent value="permissions">
            <PermissionsTab />
          </TabsContent>
        </Tabs>
      </div>
    </>
  );
}
