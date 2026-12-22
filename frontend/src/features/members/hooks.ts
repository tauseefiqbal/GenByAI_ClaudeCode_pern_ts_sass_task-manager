import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type { OrgRole } from '@keystone/shared';
import { queryKeys } from '@/lib/query-keys';
import { membersApi, type MemberListParams } from './api';

export function useMembers(orgId: string, params: MemberListParams) {
  return useQuery({
    queryKey: queryKeys.members(orgId, params),
    queryFn: () => membersApi.list(orgId, params),
    placeholderData: keepPreviousData,
  });
}

export function useOrgInvitations(orgId: string, enabled = true) {
  return useQuery({
    queryKey: queryKeys.orgInvitations(orgId),
    queryFn: () => membersApi.invitations(orgId),
    enabled,
  });
}

function useInvalidate(orgId: string) {
  const qc = useQueryClient();
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: queryKeys.membersAll(orgId) }),
      qc.invalidateQueries({ queryKey: queryKeys.orgInvitations(orgId) }),
      qc.invalidateQueries({ queryKey: queryKeys.dashboard(orgId) }),
      qc.invalidateQueries({ queryKey: queryKeys.subscription(orgId) }),
    ]);
}

export function useUpdateMemberRole(orgId: string) {
  const invalidate = useInvalidate(orgId);
  return useMutation({
    mutationFn: ({ memberId, role }: { memberId: string; role: OrgRole }) =>
      membersApi.updateRole(orgId, memberId, role),
    onSuccess: () => {
      toast.success('Role updated');
      return invalidate();
    },
  });
}

export function useRemoveMember(orgId: string) {
  const invalidate = useInvalidate(orgId);
  return useMutation({
    mutationFn: (memberId: string) => membersApi.remove(orgId, memberId),
    onSuccess: () => {
      toast.success('Member removed');
      return invalidate();
    },
  });
}

export function useInviteMember(orgId: string) {
  const invalidate = useInvalidate(orgId);
  return useMutation({
    mutationFn: ({ email, role }: { email: string; role: OrgRole }) =>
      membersApi.invite(orgId, email, role),
    meta: { silent: true },
    onSuccess: (inv) => {
      toast.success(`Invitation sent to ${inv.email}`);
      return invalidate();
    },
  });
}

export function useRevokeInvitation(orgId: string) {
  const invalidate = useInvalidate(orgId);
  return useMutation({
    mutationFn: (id: string) => membersApi.revoke(orgId, id),
    onSuccess: () => {
      toast.success('Invitation revoked');
      return invalidate();
    },
  });
}

export function useResendInvitation(orgId: string) {
  const invalidate = useInvalidate(orgId);
  return useMutation({
    mutationFn: (id: string) => membersApi.resend(orgId, id),
    onSuccess: () => {
      toast.success('Invitation resent');
      return invalidate();
    },
  });
}
