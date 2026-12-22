import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { queryKeys } from '@/lib/query-keys';
import { useOrgStore } from '@/stores/org-store';
import { invitationsApi } from './api';

export function useMyInvitations() {
  return useQuery({ queryKey: queryKeys.myInvitations, queryFn: invitationsApi.mine });
}

function useAfterJoin() {
  const qc = useQueryClient();
  const setOrg = useOrgStore((s) => s.setCurrentOrgId);
  return async ({ organizationId }: { organizationId: string }) => {
    setOrg(organizationId);
    toast.success('You joined the organization');
    await Promise.all([
      qc.invalidateQueries({ queryKey: queryKeys.me }),
      qc.invalidateQueries({ queryKey: queryKeys.myInvitations }),
    ]);
  };
}

export function useAcceptInvitation() {
  return useMutation({ mutationFn: invitationsApi.accept, onSuccess: useAfterJoin() });
}

export function useAcceptInvitationByToken() {
  return useMutation({
    mutationFn: invitationsApi.acceptByToken,
    meta: { silent: true },
    onSuccess: useAfterJoin(),
  });
}

export function useRejectInvitation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: invitationsApi.reject,
    onSuccess: () => {
      toast.success('Invitation declined');
      return qc.invalidateQueries({ queryKey: queryKeys.myInvitations });
    },
  });
}
