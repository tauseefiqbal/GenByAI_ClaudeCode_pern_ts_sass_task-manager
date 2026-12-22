import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/lib/query-keys';
import { useUiStore } from '@/stores/ui-store';
import { useOrgStore } from '@/stores/org-store';
import { authApi, type LoginInput, type RegisterInput } from './api';

export function useMe() {
  return useQuery({ queryKey: queryKeys.me, queryFn: authApi.me, staleTime: 5 * 60_000 });
}

/** Returns the authenticated user's data; only call beneath a RequireAuth guard. */
export function useAuthenticatedMe() {
  const { data } = useMe();
  if (!data) throw new Error('useAuthenticatedMe used outside an authenticated route');
  return data;
}

function useApplyServerPreferences() {
  const setTheme = useUiStore((s) => s.setTheme);
  return (theme?: 'LIGHT' | 'DARK' | 'SYSTEM') => {
    if (theme) setTheme(theme.toLowerCase() as 'light' | 'dark' | 'system');
  };
}

export function useLogin() {
  const qc = useQueryClient();
  const applyPrefs = useApplyServerPreferences();
  return useMutation({
    mutationFn: (input: LoginInput) => authApi.login(input),
    meta: { silent: true },
    onSuccess: async () => {
      qc.clear();
      const me = await qc.fetchQuery({ queryKey: queryKeys.me, queryFn: authApi.me });
      applyPrefs(me?.preferences.theme);
    },
  });
}

export function useRegister() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: RegisterInput) => authApi.register(input),
    meta: { silent: true },
    onSuccess: async () => {
      qc.clear();
      await qc.fetchQuery({ queryKey: queryKeys.me, queryFn: authApi.me });
    },
  });
}

export function useLogout() {
  const qc = useQueryClient();
  const setOrg = useOrgStore((s) => s.setCurrentOrgId);
  return useMutation({
    mutationFn: authApi.logout,
    onSettled: () => {
      setOrg(null);
      qc.clear();
      qc.setQueryData(queryKeys.me, null);
    },
  });
}
