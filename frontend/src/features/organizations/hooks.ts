import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { MembershipSummaryDto, Permission } from '@keystone/shared';
import { queryKeys } from '@/lib/query-keys';
import { useOrgStore } from '@/stores/org-store';
import { useMe } from '@/features/auth/hooks';
import { organizationsApi } from './api';

/**
 * Resolves the active organization from (in order) the persisted selection, the user's
 * server-side default and their first membership. Only ids are stored client-side.
 */
export function useActiveOrganization(): {
  orgId: string | null;
  summary: MembershipSummaryDto | null;
  memberships: MembershipSummaryDto[];
} {
  const { data: me } = useMe();
  const selected = useOrgStore((s) => s.currentOrgId);
  const memberships = me?.memberships ?? [];
  const pick = (id: string | null | undefined) =>
    id ? memberships.find((m) => m.organizationId === id) : undefined;
  const summary =
    pick(selected) ?? pick(me?.preferences.defaultOrganizationId) ?? memberships[0] ?? null;
  return { orgId: summary?.organizationId ?? null, summary, memberships };
}

/** The org id for pages rendered beneath RequireOrg (always present there). */
export function useOrgId(): string {
  const { orgId } = useActiveOrganization();
  if (!orgId) throw new Error('useOrgId used outside an organization route');
  return orgId;
}

export function useMembership(orgId: string | null) {
  return useQuery({
    queryKey: queryKeys.membership(orgId ?? 'none'),
    queryFn: () => organizationsApi.membership(orgId!),
    enabled: Boolean(orgId),
    staleTime: 60_000,
  });
}

/** UI-level permission check. The backend independently enforces every permission. */
export function usePermissions() {
  const { orgId } = useActiveOrganization();
  const { data } = useMembership(orgId);
  const set = new Set<Permission>(data?.permissions ?? []);
  return {
    membership: data,
    can: (p: Permission) => set.has(p),
    hasFeature: (f: string) => Boolean(data?.features.includes(f as never)),
  };
}

export function useSwitchOrganization() {
  const qc = useQueryClient();
  const setCurrent = useOrgStore((s) => s.setCurrentOrgId);
  return (orgId: string) => {
    setCurrent(orgId);
    void qc.invalidateQueries({ queryKey: queryKeys.membership(orgId) });
  };
}

export function useCreateOrganization() {
  const qc = useQueryClient();
  const setCurrent = useOrgStore((s) => s.setCurrentOrgId);
  return useMutation({
    mutationFn: organizationsApi.create,
    meta: { silent: true },
    onSuccess: async (org) => {
      setCurrent(org.id);
      await qc.invalidateQueries({ queryKey: queryKeys.me });
    },
  });
}

export function useUpdateOrganization(orgId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { name?: string; slug?: string }) => organizationsApi.update(orgId, input),
    meta: { silent: true },
    onSuccess: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: queryKeys.me }),
        qc.invalidateQueries({ queryKey: queryKeys.membership(orgId) }),
      ]),
  });
}

function useLeaveCurrent() {
  const qc = useQueryClient();
  const setCurrent = useOrgStore((s) => s.setCurrentOrgId);
  return async () => {
    setCurrent(null);
    qc.removeQueries({ queryKey: ['org'] });
    await qc.invalidateQueries({ queryKey: queryKeys.me });
  };
}

export function useDeleteOrganization(orgId: string) {
  const reset = useLeaveCurrent();
  return useMutation({
    mutationFn: (confirmName: string) => organizationsApi.remove(orgId, confirmName),
    onSuccess: reset,
  });
}

export function useLeaveOrganization(orgId: string) {
  const reset = useLeaveCurrent();
  return useMutation({ mutationFn: () => organizationsApi.leave(orgId), onSuccess: reset });
}

export function useTransferOwnership(orgId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) => organizationsApi.transfer(orgId, userId),
    onSuccess: () =>
      qc
        .invalidateQueries({ queryKey: ['org', orgId] })
        .then(() => qc.invalidateQueries({ queryKey: queryKeys.me })),
  });
}

export function useDashboard(orgId: string) {
  return useQuery({
    queryKey: queryKeys.dashboard(orgId),
    queryFn: () => organizationsApi.dashboard(orgId),
  });
}
