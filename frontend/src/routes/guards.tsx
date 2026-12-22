import type { ReactNode } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router';
import type { Permission } from '@keystone/shared';
import { ShieldAlert } from 'lucide-react';
import { EmptyState, ErrorState, FullPageLoader } from '@/components/common/states';
import { useMe } from '@/features/auth/hooks';
import {
  useActiveOrganization,
  useMembership,
  usePermissions,
} from '@/features/organizations/hooks';

/** Client-side route protection. This is UX only — the API independently authenticates every request. */
export function RequireAuth() {
  const { data: me, isPending, error, refetch } = useMe();
  const location = useLocation();
  if (isPending) return <FullPageLoader />;
  if (error)
    return (
      <div className="p-8">
        <ErrorState error={error} onRetry={() => void refetch()} />
      </div>
    );
  if (!me) {
    const next = `${location.pathname}${location.search}`;
    return <Navigate to={`/login?next=${encodeURIComponent(next)}`} replace />;
  }
  return <Outlet />;
}

export function RequireGuest() {
  const { data: me, isPending } = useMe();
  const location = useLocation();
  if (isPending) return <FullPageLoader />;
  if (me) {
    const next = new URLSearchParams(location.search).get('next');
    // Only allow same-app relative redirects (prevents open-redirects).
    const safe = next && next.startsWith('/') && !next.startsWith('//') ? next : '/app';
    return <Navigate to={safe} replace />;
  }
  return <Outlet />;
}

/** Ensures the user belongs to at least one organization and its membership is loaded. */
export function RequireOrg() {
  const { orgId } = useActiveOrganization();
  const membership = useMembership(orgId);
  if (!orgId) return <Navigate to="/onboarding" replace />;
  if (membership.isPending) return <FullPageLoader />;
  if (membership.error)
    return (
      <div className="p-8">
        <ErrorState error={membership.error} onRetry={() => void membership.refetch()} />
      </div>
    );
  return <Outlet />;
}

export function RequirePermission({
  permission,
  children,
}: {
  permission: Permission;
  children: ReactNode;
}) {
  const { can } = usePermissions();
  if (!can(permission)) {
    return (
      <EmptyState
        icon={ShieldAlert}
        title="You don't have access to this page"
        description="Ask an organization owner or admin to grant you the required role."
      />
    );
  }
  return <>{children}</>;
}

export function RequireSuperAdmin({ children }: { children: ReactNode }) {
  const { data: me } = useMe();
  if (me?.user.platformRole !== 'SUPER_ADMIN') return <Navigate to="/app" replace />;
  return <>{children}</>;
}
