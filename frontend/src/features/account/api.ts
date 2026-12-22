import type { UserDto, UserPreferencesDto } from '@keystone/shared';
import { api, unwrap } from '@/lib/api-client';

export const accountApi = {
  updateProfile: (input: {
    firstName?: string;
    lastName?: string;
    jobTitle?: string | null;
    avatarUrl?: string | null;
  }) => unwrap<UserDto>(api.patch('/users/me', input)),
  updatePreferences: (input: Partial<UserPreferencesDto>) =>
    unwrap<UserPreferencesDto>(api.patch('/users/me/preferences', input)),
  deactivate: (password: string, reason?: string) =>
    unwrap<null>(api.post('/users/me/deactivate', { password, reason })),
};
