import type { NotificationCategory } from '@prisma/client';
import type { DbClient } from '@/config/prisma';

export interface NewNotification {
  userId: string;
  category: NotificationCategory;
  title: string;
  body: string;
  link?: string | null;
  organizationId?: string | null;
}

export const notificationService = {
  async notify(db: DbClient, n: NewNotification): Promise<void> {
    await db.notification.create({
      data: {
        userId: n.userId,
        category: n.category,
        title: n.title.slice(0, 160),
        body: n.body.slice(0, 1000),
        link: n.link ?? null,
        organizationId: n.organizationId ?? null,
      },
    });
  },

  async notifyMany(
    db: DbClient,
    userIds: string[],
    n: Omit<NewNotification, 'userId'>,
  ): Promise<void> {
    if (userIds.length === 0) return;
    await db.notification.createMany({
      data: [...new Set(userIds)].map((userId) => ({
        userId,
        category: n.category,
        title: n.title.slice(0, 160),
        body: n.body.slice(0, 1000),
        link: n.link ?? null,
        organizationId: n.organizationId ?? null,
      })),
    });
  },

  /** Notifies members of an organization holding one of the given roles (e.g. owners/admins). */
  async notifyOrgRoles(
    db: DbClient,
    organizationId: string,
    roleKeys: string[],
    n: Omit<NewNotification, 'userId' | 'organizationId'>,
    excludeUserId?: string,
  ): Promise<void> {
    const members = await db.organizationMember.findMany({
      where: { organizationId, role: { key: { in: roleKeys } } },
      select: { userId: true },
    });
    const ids = members.map((m) => m.userId).filter((id) => id !== excludeUserId);
    await this.notifyMany(db, ids, { ...n, organizationId });
  },
};
