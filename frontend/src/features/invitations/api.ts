import type { InvitationDto } from '@keystone/shared';
import { api, unwrap } from '@/lib/api-client';

export const invitationsApi = {
  mine: () => unwrap<InvitationDto[]>(api.get('/invitations')),
  preview: (token: string) =>
    unwrap<InvitationDto>(api.get(`/invitations/token/${encodeURIComponent(token)}`)),
  acceptByToken: (token: string) =>
    unwrap<{ organizationId: string }>(api.post('/invitations/accept', { token })),
  accept: (id: string) => unwrap<{ organizationId: string }>(api.post(`/invitations/${id}/accept`)),
  reject: (id: string) => unwrap<null>(api.post(`/invitations/${id}/reject`)),
};
