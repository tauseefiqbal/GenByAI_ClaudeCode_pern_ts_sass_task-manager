import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type { BillingInterval, PlanCode } from '@keystone/shared';
import { queryKeys } from '@/lib/query-keys';
import { billingApi } from './api';

export const usePlans = () =>
  useQuery({ queryKey: queryKeys.plans, queryFn: billingApi.plans, staleTime: 5 * 60_000 });
export const useSubscription = (orgId: string) =>
  useQuery({
    queryKey: queryKeys.subscription(orgId),
    queryFn: () => billingApi.subscription(orgId),
  });
export const usePayments = (orgId: string, page: number) =>
  useQuery({
    queryKey: queryKeys.payments(orgId, page),
    queryFn: () => billingApi.payments(orgId, page),
    placeholderData: keepPreviousData,
  });

function useRefreshBilling(orgId: string) {
  const qc = useQueryClient();
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: queryKeys.subscription(orgId) }),
      qc.invalidateQueries({ queryKey: queryKeys.membership(orgId) }),
      qc.invalidateQueries({ queryKey: queryKeys.dashboard(orgId) }),
      qc.invalidateQueries({ queryKey: queryKeys.me }),
    ]);
}

export function useBillingActions(orgId: string) {
  const refresh = useRefreshBilling(orgId);
  const redirect = ({ url }: { url: string }) => window.location.assign(url);
  return {
    startTrial: useMutation({
      mutationFn: (plan: PlanCode) => billingApi.startTrial(orgId, plan),
      onSuccess: () => {
        toast.success('Trial started — enjoy the upgrade!');
        return refresh();
      },
    }),
    checkout: useMutation({
      mutationFn: ({ plan, interval }: { plan: PlanCode; interval: BillingInterval }) =>
        billingApi.checkout(orgId, plan, interval),
      onSuccess: redirect,
    }),
    changePlan: useMutation({
      mutationFn: ({ plan, interval }: { plan: PlanCode; interval: BillingInterval }) =>
        billingApi.changePlan(orgId, plan, interval),
      onSuccess: () => {
        toast.success('Plan updated');
        return refresh();
      },
    }),
    cancel: useMutation({
      mutationFn: () => billingApi.cancel(orgId),
      onSuccess: () => {
        toast.success('Subscription canceled');
        return refresh();
      },
    }),
    resume: useMutation({
      mutationFn: () => billingApi.resume(orgId),
      onSuccess: () => {
        toast.success('Subscription resumed');
        return refresh();
      },
    }),
    portal: useMutation({ mutationFn: () => billingApi.portal(orgId), onSuccess: redirect }),
  };
}
