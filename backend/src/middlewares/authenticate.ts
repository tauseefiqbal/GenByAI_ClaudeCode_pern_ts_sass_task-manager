import type { RequestHandler } from 'express';
import { prisma } from '@/config/prisma';
import { COOKIE_NAMES } from '@/config/constants';
import { UnauthorizedError } from '@/errors/AppError';
import { verifyAccessToken } from '@/modules/auth/token.service';

/**
 * Verifies the access-token cookie and confirms the backing session is still valid
 * (not revoked/expired, user active, password not changed since issuance).
 */
export const authenticate: RequestHandler = async (req, _res, next) => {
  const token = req.cookies?.[COOKIE_NAMES.accessToken] as string | undefined;
  if (!token) throw new UnauthorizedError();

  const payload = verifyAccessToken(token);
  const session = await prisma.session.findUnique({
    where: { id: payload.sid },
    select: {
      userId: true,
      revokedAt: true,
      expiresAt: true,
      user: {
        select: {
          id: true,
          email: true,
          status: true,
          platformRole: true,
          emailVerifiedAt: true,
          passwordChangedAt: true,
        },
      },
    },
  });

  if (
    !session ||
    session.userId !== payload.sub ||
    session.revokedAt ||
    session.expiresAt.getTime() <= Date.now()
  ) {
    throw new UnauthorizedError('Session is no longer valid', 'SESSION_INVALID');
  }
  const { user } = session;
  if (user.status !== 'ACTIVE')
    throw new UnauthorizedError('Account is deactivated', 'ACCOUNT_DEACTIVATED');
  // Tokens issued before a password change are rejected (1s tolerance for same-second issuance).
  if (payload.iat * 1000 < user.passwordChangedAt.getTime() - 1000) {
    throw new UnauthorizedError('Session is no longer valid', 'SESSION_INVALID');
  }

  req.auth = {
    userId: user.id,
    sessionId: payload.sid,
    email: user.email,
    platformRole: user.platformRole,
    emailVerified: user.emailVerifiedAt !== null,
  };
  next();
};
