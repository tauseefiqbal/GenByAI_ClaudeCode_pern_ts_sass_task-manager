import type { InvitationDto, MemberDto, OrgRole, SortOrder } from '@keystone/shared';
import { api, cleanParams, unwrap, unwrapPage } from '@/lib/api-client';

export interface MemberListParams {
  page: number;
  pageSize: number;
  search?: string;
  role?: OrgRole;
  sortBy: 'joinedAt' | 'name' | 'email' | 'role';
  sortOrder: SortOrder;
}

export const membersApi = {
  list: (orgId: string, params: MemberListParams) =>
    unwrapPage<MemberDto>(
      api.get(`/organizations/${orgId}/members`, { params: cleanParams(params) }),
    ),
  updateRole: (orgId: string, memberId: string, role: OrgRole) =>
    unwrap<MemberDto>(api.patch(`/organizations/${orgId}/members/${memberId}`, { role })),
  remove: (orgId: string, memberId: string) =>
    unwrap<null>(api.delete(`/organizations/${orgId}/members/${memberId}`)),
  invitations: (orgId: string) =>
    unwrap<InvitationDto[]>(
      api.get(`/organizations/${orgId}/invitations`, { params: { status: 'PENDING' } }),
    ),
  invite: (orgId: string, email: string, role: OrgRole) =>
    unwrap<InvitationDto>(api.post(`/organizations/${orgId}/invitations`, { email, role })),
  revoke: (orgId: string, id: string) =>
    unwrap<null>(api.delete(`/organizations/${orgId}/invitations/${id}`)),
  resend: (orgId: string, id: string) =>
    unwrap<InvitationDto>(api.post(`/organizations/${orgId}/invitations/${id}/resend`)),
};
