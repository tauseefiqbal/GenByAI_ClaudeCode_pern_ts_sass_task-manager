import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { NotificationDto } from '@keystone/shared';
import { queryKeys } from '@/lib/query-keys';
import { notificationsApi, type NotificationParams } from './api';

export function useUnreadCount() {
  return useQuery({
    queryKey: queryKeys.unreadCount,
    queryFn: notificationsApi.unreadCount,
    refetchInterval: 60_000,
  });
}

export function useNotifications(params: NotificationParams) {
  return useQuery({
    queryKey: queryKeys.notifications(params),
    queryFn: () => notificationsApi.list(params),
    placeholderData: keepPreviousData,
  });
}

type ListData = Awaited<ReturnType<typeof notificationsApi.list>>;

/** Optimistically marks notifications read across every cached list, rolling back on failure. */
export function useMarkRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string | 'all') =>
      id === 'all' ? notificationsApi.markAllRead() : notificationsApi.markRead(id),
    onMutate: async (id) => {
      await qc.cancelQueries({ queryKey: queryKeys.notificationsAll });
      const snapshot = qc.getQueriesData<ListData | number>({
        queryKey: queryKeys.notificationsAll,
      });
      const now = new Date().toISOString();
      const mark = (n: NotificationDto) =>
        (id === 'all' || n.id === id) && !n.readAt ? { ...n, readAt: now } : n;
      qc.setQueriesData<ListData>({ queryKey: ['notifications', 'list'] }, (old) =>
        old ? { ...old, items: old.items.map(mark) } : old,
      );
      qc.setQueryData<number>(queryKeys.unreadCount, (c) =>
        id === 'all' ? 0 : Math.max(0, (c ?? 1) - 1),
      );
      return { snapshot };
    },
    onError: (_e, _id, ctx) => ctx?.snapshot.forEach(([key, data]) => qc.setQueryData(key, data)),
    onSettled: () => qc.invalidateQueries({ queryKey: queryKeys.notificationsAll }),
  });
}

export function useDeleteNotification() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: notificationsApi.remove,
    onSettled: () => qc.invalidateQueries({ queryKey: queryKeys.notificationsAll }),
  });
}
