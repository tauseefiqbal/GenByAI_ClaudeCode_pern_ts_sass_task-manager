import type { DbClient } from '@/config/prisma';

export const sessionRepository = {
  createSession(
    db: DbClient,
    data: { userId: string; userAgent: string | null; ipAddress: string | null; expiresAt: Date },
  ) {
    return db.session.create({ data });
  },

  createRefreshToken(
    db: DbClient,
    data: { sessionId: string; tokenHash: string; expiresAt: Date },
  ) {
    return db.refreshToken.create({ data });
  },

  findRefreshTokenByHash(db: DbClient, tokenHash: string) {
    return db.refreshToken.findUnique({
      where: { tokenHash },
      include: {
        session: {
          include: { user: { select: { id: true, status: true, email: true, firstName: true } } },
        },
      },
    });
  },

  /** Atomically marks a token as used; returns false if another request already rotated it. */
  async markRefreshTokenUsed(db: DbClient, id: string): Promise<boolean> {
    const result = await db.refreshToken.updateMany({
      where: { id, usedAt: null },
      data: { usedAt: new Date() },
    });
    return result.count === 1;
  },

  touchSession(db: DbClient, id: string, expiresAt: Date) {
    return db.session.update({ where: { id }, data: { lastUsedAt: new Date(), expiresAt } });
  },

  revokeSession(db: DbClient, id: string, reason: string) {
    return db.session.updateMany({
      where: { id, revokedAt: null },
      data: { revokedAt: new Date(), revokedReason: reason },
    });
  },

  revokeAllForUser(db: DbClient, userId: string, reason: string, exceptSessionId?: string) {
    return db.session.updateMany({
      where: {
        userId,
        revokedAt: null,
        ...(exceptSessionId ? { id: { not: exceptSessionId } } : {}),
      },
      data: { revokedAt: new Date(), revokedReason: reason },
    });
  },

  listActiveForUser(db: DbClient, userId: string) {
    return db.session.findMany({
      where: { userId, revokedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { lastUsedAt: 'desc' },
    });
  },

  findSessionForUser(db: DbClient, id: string, userId: string) {
    return db.session.findFirst({ where: { id, userId } });
  },
};

export const verificationTokenRepository = {
  create(
    db: DbClient,
    data: {
      userId: string;
      type: 'EMAIL_VERIFICATION' | 'PASSWORD_RESET';
      tokenHash: string;
      expiresAt: Date;
    },
  ) {
    return db.verificationToken.create({ data });
  },

  /** Invalidates outstanding tokens of a type, so only the latest emailed link works. */
  invalidateOutstanding(
    db: DbClient,
    userId: string,
    type: 'EMAIL_VERIFICATION' | 'PASSWORD_RESET',
  ) {
    return db.verificationToken.updateMany({
      where: { userId, type, usedAt: null },
      data: { usedAt: new Date() },
    });
  },

  findValid(db: DbClient, tokenHash: string, type: 'EMAIL_VERIFICATION' | 'PASSWORD_RESET') {
    return db.verificationToken.findFirst({
      where: { tokenHash, type, usedAt: null, expiresAt: { gt: new Date() } },
      include: { user: true },
    });
  },

  async consume(db: DbClient, id: string): Promise<boolean> {
    const result = await db.verificationToken.updateMany({
      where: { id, usedAt: null },
      data: { usedAt: new Date() },
    });
    return result.count === 1;
  },
};
