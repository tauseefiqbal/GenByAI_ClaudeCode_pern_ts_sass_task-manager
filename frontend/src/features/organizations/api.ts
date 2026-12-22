import type {
  CurrentMembershipDto,
  DashboardDto,
  MembershipSummaryDto,
  OrganizationDto,
} from '@keystone/shared';
import { api, unwrap } from '@/lib/api-client';

export const organizationsApi = {
  list: () => unwrap<MembershipSummaryDto[]>(api.get('/organizations')),
  create: (input: { name: string; slug?: string }) =>
    unwrap<OrganizationDto>(api.post('/organizations', input)),
  membership: (orgId: string) => unwrap<CurrentMembershipDto>(api.get(`/organizations/${orgId}`)),
  update: (orgId: string, input: { name?: string; slug?: string; logoUrl?: string | null }) =>
    unwrap<OrganizationDto>(api.patch(`/organizations/${orgId}`, input)),
  remove: (orgId: string, confirmName: string) =>
    unwrap<null>(api.delete(`/organizations/${orgId}`, { data: { confirmName } })),
  transfer: (orgId: string, newOwnerUserId: string) =>
    unwrap<OrganizationDto>(
      api.post(`/organizations/${orgId}/transfer-ownership`, { newOwnerUserId }),
    ),
  leave: (orgId: string) => unwrap<null>(api.post(`/organizations/${orgId}/leave`)),
  dashboard: (orgId: string) => unwrap<DashboardDto>(api.get(`/organizations/${orgId}/dashboard`)),
};
