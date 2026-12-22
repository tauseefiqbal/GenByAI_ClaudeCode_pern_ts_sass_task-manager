import type { Request, Response } from 'express';
import type { Prisma } from '@prisma/client';
import { z } from 'zod';
import type { NotificationDto } from '@keystone/shared';
import { prisma } from '@/config/prisma';
import { NotFoundError } from '@/errors/AppError';
import { getQuery } from '@/middlewares/validate';
import { buildPaginationMeta, toSkipTake } from '@/utils/pagination';
import { param, requireAuth } from '@/utils/request';
import { sendSuccess } from '@/utils/response';

export const listNotificationsQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  unread: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => (v === undefined ? undefined : v === 'true')),
  category: z
    .enum(['SYSTEM', 'ORGANIZATION', 'INVITATION', 'BILLING', 'SECURITY', 'PROJECT'])
    .optional(),
});
type ListNotificationsQuery = z.infer<typeof listNotificationsQuery>;

export const notificationIdParams = z.object({ notificationId: z.uuid() });

type NotificationRow = Prisma.NotificationGetPayload<object>;

function toDto(n: NotificationRow): NotificationDto {
  return {
    id: n.id,
    category: n.category,
    title: n.title,
    body: n.body,
    link: n.link,
    organizationId: n.organizationId,
    readAt: n.readAt?.toISOString() ?? null,
    createdAt: n.createdAt.toISOString(),
  };
}

/** Notifications are strictly user-scoped: every query filters on the caller's userId. */
export const notificationController = {
  async list(req: Request, res: Response) {
    const { userId } = requireAuth(req);
    const q = getQuery<ListNotificationsQuery>(req);
    const where: Prisma.NotificationWhereInput = {
      userId,
      ...(q.unread === true
        ? { readAt: null }
        : q.unread === false
          ? { readAt: { not: null } }
          : {}),
      ...(q.category ? { category: q.category } : {}),
    };
    const [rows, total, unreadCount] = await Promise.all([
      prisma.notification.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        ...toSkipTake(q.page, q.pageSize),
      }),
      prisma.notification.count({ where }),
      prisma.notification.count({ where: { userId, readAt: null } }),
    ]);
    res.setHeader('Cache-Control', 'no-store');
    sendSuccess(res, rows.map(toDto), 'Notifications', 200, {
      ...buildPaginationMeta(q.page, q.pageSize, total),
      unreadCount,
    });
  },

  async unreadCount(req: Request, res: Response) {
    const { userId } = requireAuth(req);
    const count = await prisma.notification.count({ where: { userId, readAt: null } });
    res.setHeader('Cache-Control', 'no-store');
    sendSuccess(res, { count }, 'Unread count');
  },

  async markRead(req: Request, res: Response) {
    const { userId } = requireAuth(req);
    const result = await prisma.notification.updateMany({
      where: { id: param(req, 'notificationId'), userId, readAt: null },
      data: { readAt: new Date() },
    });
    if (result.count === 0) {
      const exists = await prisma.notification.count({
        where: { id: param(req, 'notificationId'), userId },
      });
      if (!exists) throw new NotFoundError('Notification');
    }
    sendSuccess(res, null, 'Notification marked as read');
  },

  async markAllRead(req: Request, res: Response) {
    const { userId } = requireAuth(req);
    const { count } = await prisma.notification.updateMany({
      where: { userId, readAt: null },
      data: { readAt: new Date() },
    });
    sendSuccess(res, { updated: count }, 'All notifications marked as read');
  },

  async remove(req: Request, res: Response) {
    const { userId } = requireAuth(req);
    const { count } = await prisma.notification.deleteMany({
      where: { id: param(req, 'notificationId'), userId },
    });
    if (count === 0) throw new NotFoundError('Notification');
    sendSuccess(res, null, 'Notification deleted');
  },
};
