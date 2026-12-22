import type {
  BillingInterval,
  PaymentDto,
  PlanCode,
  PlanDto,
  SubscriptionDto,
} from '@keystone/shared';
import { api, unwrap, unwrapPage } from '@/lib/api-client';

export const billingApi = {
  plans: () => unwrap<PlanDto[]>(api.get('/plans')),
  subscription: (orgId: string) =>
    unwrap<SubscriptionDto>(api.get(`/organizations/${orgId}/billing/subscription`)),
  payments: (orgId: string, page: number) =>
    unwrapPage<PaymentDto>(
      api.get(`/organizations/${orgId}/billing/payments`, { params: { page, pageSize: 10 } }),
    ),
  startTrial: (orgId: string, planCode: PlanCode) =>
    unwrap<SubscriptionDto>(api.post(`/organizations/${orgId}/billing/trial`, { planCode })),
  checkout: (orgId: string, planCode: PlanCode, interval: BillingInterval) =>
    unwrap<{ url: string }>(
      api.post(`/organizations/${orgId}/billing/checkout`, { planCode, interval }),
    ),
  changePlan: (orgId: string, planCode: PlanCode, interval: BillingInterval) =>
    unwrap<SubscriptionDto>(
      api.post(`/organizations/${orgId}/billing/change-plan`, { planCode, interval }),
    ),
  cancel: (orgId: string) =>
    unwrap<SubscriptionDto>(api.post(`/organizations/${orgId}/billing/cancel`)),
  resume: (orgId: string) =>
    unwrap<SubscriptionDto>(api.post(`/organizations/${orgId}/billing/resume`)),
  portal: (orgId: string) =>
    unwrap<{ url: string }>(api.post(`/organizations/${orgId}/billing/portal`)),
};
