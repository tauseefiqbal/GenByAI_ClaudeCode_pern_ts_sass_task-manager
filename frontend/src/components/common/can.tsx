import type { ReactNode } from 'react';
import type { Permission } from '@keystone/shared';
import { usePermissions } from '@/features/organizations/hooks';

/** Hides UI the user cannot use. This is a UX affordance only — the API enforces authorization. */
export function Can({
  permission,
  children,
  fallback = null,
}: {
  permission: Permission;
  children: ReactNode;
  fallback?: ReactNode;
}) {
  const { can } = usePermissions();
  return <>{can(permission) ? children : fallback}</>;
}
