import type { NotificationCategory, NotificationDto, PaginationMeta } from '@keystone/shared';
import { api, cleanParams, unwrap } from '@/lib/api-client';

export interface NotificationParams {
  page: number;
  pageSize: number;
  unread?: boolean;
  category?: NotificationCategory;
}

export const notificationsApi = {
  async list(params: NotificationParams) {
    const res = await api.get('/notifications', {
      params: cleanParams({
        ...params,
        unread: params.unread === undefined ? undefined : String(params.unread),
      }),
    });
    return {
      items: res.data.data as NotificationDto[],
      meta: res.data.meta as PaginationMeta & { unreadCount: number },
    };
  },
  unreadCount: () =>
    unwrap<{ count: number }>(api.get('/notifications/unread-count')).then((d) => d.count),
  markRead: (id: string) => unwrap<null>(api.post(`/notifications/${id}/read`)),
  markAllRead: () => unwrap<{ updated: number }>(api.post('/notifications/read-all')),
  remove: (id: string) => unwrap<null>(api.delete(`/notifications/${id}`)),
};
