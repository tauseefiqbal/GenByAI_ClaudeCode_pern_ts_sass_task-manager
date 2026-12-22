import type { RequestHandler } from 'express';
import { COOKIE_NAMES, CSRF_HEADER } from '@/config/constants';
import { ForbiddenError } from '@/errors/AppError';
import { generateToken, safeEqual } from '@/utils/crypto';
import { setCsrfCookie } from '@/utils/cookies';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/** Returns the current CSRF token, issuing a fresh signed cookie when none exists. */
export function ensureCsrfToken(
  req: Parameters<RequestHandler>[0],
  res: Parameters<RequestHandler>[1],
): string {
  const existing = req.signedCookies?.[COOKIE_NAMES.csrf] as string | false | undefined;
  if (typeof existing === 'string' && existing.length > 0) return existing;
  const token = generateToken(32);
  setCsrfCookie(res, token);
  return token;
}

/**
 * Synchronizer-token CSRF protection (in addition to SameSite cookies + strict CORS).
 * The token lives in a signed, HttpOnly cookie and is handed to the SPA via GET /auth/csrf;
 * unsafe requests must echo it in the X-CSRF-Token header.
 */
export function csrfProtection(options: { ignorePaths?: string[] } = {}): RequestHandler {
  const ignore = options.ignorePaths ?? [];
  return (req, _res, next) => {
    if (SAFE_METHODS.has(req.method) || ignore.some((p) => req.path.startsWith(p))) return next();
    const cookieToken = req.signedCookies?.[COOKIE_NAMES.csrf] as string | false | undefined;
    const headerToken = req.get(CSRF_HEADER);
    if (typeof cookieToken !== 'string' || !headerToken || !safeEqual(cookieToken, headerToken)) {
      return next(new ForbiddenError('Invalid or missing CSRF token', 'CSRF_INVALID'));
    }
    next();
  };
}
