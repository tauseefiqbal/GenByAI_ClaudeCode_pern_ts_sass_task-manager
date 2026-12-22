import type { CookieOptions, Response } from 'express';
import { env, isProduction } from '@/config/env';
import { API_PREFIX, COOKIE_NAMES } from '@/config/constants';

const base: CookieOptions = {
  httpOnly: true,
  secure: isProduction,
  sameSite: 'lax',
  ...(env.COOKIE_DOMAIN ? { domain: env.COOKIE_DOMAIN } : {}),
};

/** Refresh token is only ever sent to the auth endpoints. */
const REFRESH_PATH = `${API_PREFIX}/auth`;

export function setAuthCookies(res: Response, accessToken: string, refreshToken: string): void {
  res.cookie(COOKIE_NAMES.accessToken, accessToken, {
    ...base,
    path: '/',
    maxAge: env.ACCESS_TOKEN_TTL_MINUTES * 60 * 1000,
  });
  res.cookie(COOKIE_NAMES.refreshToken, refreshToken, {
    ...base,
    path: REFRESH_PATH,
    maxAge: env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000,
  });
}

export function clearAuthCookies(res: Response): void {
  res.clearCookie(COOKIE_NAMES.accessToken, { ...base, path: '/' });
  res.clearCookie(COOKIE_NAMES.refreshToken, { ...base, path: REFRESH_PATH });
}

export function setCsrfCookie(res: Response, token: string): void {
  res.cookie(COOKIE_NAMES.csrf, token, { ...base, path: '/', signed: true });
}
