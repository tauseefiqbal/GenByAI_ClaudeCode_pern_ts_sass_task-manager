import jwt from 'jsonwebtoken';
import { createHmac } from 'node:crypto';
import { env } from '@/config/env';
import { UnauthorizedError } from '@/errors/AppError';
import { generateToken } from '@/utils/crypto';

const ISSUER = 'keystone-api';
const AUDIENCE = 'keystone-web';

export interface AccessTokenPayload {
  sub: string;
  sid: string;
  iat: number;
  exp: number;
}

export function signAccessToken(userId: string, sessionId: string): string {
  return jwt.sign({ sid: sessionId }, env.JWT_ACCESS_SECRET, {
    subject: userId,
    expiresIn: env.ACCESS_TOKEN_TTL_MINUTES * 60,
    issuer: ISSUER,
    audience: AUDIENCE,
    algorithm: 'HS256',
  });
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  try {
    const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET, {
      algorithms: ['HS256'],
      issuer: ISSUER,
      audience: AUDIENCE,
    });
    if (
      typeof decoded !== 'object' ||
      typeof decoded.sub !== 'string' ||
      typeof decoded.sid !== 'string' ||
      typeof decoded.iat !== 'number' ||
      typeof decoded.exp !== 'number'
    ) {
      throw new UnauthorizedError('Invalid access token', 'INVALID_TOKEN');
    }
    return { sub: decoded.sub, sid: decoded.sid as string, iat: decoded.iat, exp: decoded.exp };
  } catch (error) {
    if (error instanceof jwt.TokenExpiredError) {
      throw new UnauthorizedError('Access token expired', 'TOKEN_EXPIRED');
    }
    if (error instanceof UnauthorizedError) throw error;
    throw new UnauthorizedError('Invalid access token', 'INVALID_TOKEN');
  }
}

/** Opaque refresh token (not a JWT) so it can be revoked and rotated server-side. */
export function generateRefreshToken(): string {
  return generateToken(48);
}

/** Refresh tokens are stored as HMAC-SHA256 digests keyed by JWT_REFRESH_SECRET (a server-side pepper). */
export function hashRefreshToken(token: string): string {
  return createHmac('sha256', env.JWT_REFRESH_SECRET).update(token).digest('hex');
}
