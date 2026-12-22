import type { MeDto, SessionDto, UserDto } from '@keystone/shared';
import { api, unwrap } from '@/lib/api-client';
import { toApiError } from '@/lib/errors';

export interface LoginInput {
  email: string;
  password: string;
}
export interface RegisterInput {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  organizationName?: string;
  invitationToken?: string;
}

export const authApi = {
  /** Returns null when there is no valid session (anonymous visitor). */
  async me(): Promise<MeDto | null> {
    try {
      return await unwrap<MeDto>(api.get('/auth/me'));
    } catch (error) {
      if (toApiError(error).status === 401) return null;
      throw error;
    }
  },
  login: (input: LoginInput) => unwrap<{ user: UserDto }>(api.post('/auth/login', input)),
  register: (input: RegisterInput) => unwrap<{ user: UserDto }>(api.post('/auth/register', input)),
  logout: () => unwrap<null>(api.post('/auth/logout')),
  verifyEmail: (token: string) => unwrap<null>(api.post('/auth/verify-email', { token })),
  resendVerification: () => unwrap<null>(api.post('/auth/resend-verification')),
  forgotPassword: (email: string) =>
    api.post('/auth/forgot-password', { email }).then((r) => r.data.message as string),
  resetPassword: (token: string, password: string) =>
    unwrap<null>(api.post('/auth/reset-password', { token, password })),
  changePassword: (currentPassword: string, newPassword: string) =>
    unwrap<null>(api.post('/auth/change-password', { currentPassword, newPassword })),
  sessions: () => unwrap<SessionDto[]>(api.get('/auth/sessions')),
  revokeSession: (id: string) => unwrap<{ current: boolean }>(api.delete(`/auth/sessions/${id}`)),
  revokeOtherSessions: () => unwrap<{ revoked: number }>(api.post('/auth/sessions/revoke-others')),
};
