import type { Request, Response } from 'express';
import { COOKIE_NAMES } from '@/config/constants';
import { env } from '@/config/env';
import { ensureCsrfToken } from '@/middlewares/csrf';
import { clearAuthCookies, setAuthCookies } from '@/utils/cookies';
import { getClientInfo, param, requireAuth } from '@/utils/request';
import { sendCreated, sendSuccess } from '@/utils/response';
import { verifyAccessToken } from './token.service';
import { authService } from './auth.service';

const noStore = (res: Response) => res.setHeader('Cache-Control', 'no-store');

export const authController = {
  csrf(req: Request, res: Response) {
    noStore(res);
    sendSuccess(res, { csrfToken: ensureCsrfToken(req, res) }, 'CSRF token issued');
  },

  async register(req: Request, res: Response) {
    const { user, tokens } = await authService.register(req.body, getClientInfo(req));
    setAuthCookies(res, tokens.accessToken, tokens.refreshToken);
    noStore(res);
    sendCreated(res, { user }, 'Account created');
  },

  async login(req: Request, res: Response) {
    const { user, tokens } = await authService.login(req.body, getClientInfo(req));
    setAuthCookies(res, tokens.accessToken, tokens.refreshToken);
    noStore(res);
    sendSuccess(res, { user }, 'Signed in successfully');
  },

  async refresh(req: Request, res: Response) {
    try {
      const tokens = await authService.refresh(
        req.cookies?.[COOKIE_NAMES.refreshToken],
        getClientInfo(req),
      );
      setAuthCookies(res, tokens.accessToken, tokens.refreshToken);
      noStore(res);
      sendSuccess(
        res,
        { expiresInSeconds: env.ACCESS_TOKEN_TTL_MINUTES * 60 },
        'Session refreshed',
      );
    } catch (error) {
      // Keep cookies on a benign tab race; clear them for every other failure.
      if (!(error instanceof Error && 'code' in error && error.code === 'REFRESH_ROTATED'))
        clearAuthCookies(res);
      throw error;
    }
  },

  async logout(req: Request, res: Response) {
    let sessionId: string | undefined;
    let userId: string | undefined;
    const access = req.cookies?.[COOKIE_NAMES.accessToken] as string | undefined;
    if (access) {
      try {
        const payload = verifyAccessToken(access);
        sessionId = payload.sid;
        userId = payload.sub;
      } catch {
        // fall back to the refresh token
      }
    }
    await authService.logout(
      { sessionId, userId, refreshToken: req.cookies?.[COOKIE_NAMES.refreshToken] },
      getClientInfo(req),
    );
    clearAuthCookies(res);
    sendSuccess(res, null, 'Signed out');
  },

  async me(req: Request, res: Response) {
    noStore(res);
    sendSuccess(res, await authService.me(requireAuth(req).userId), 'Current user');
  },

  async verifyEmail(req: Request, res: Response) {
    await authService.verifyEmail(req.body.token, getClientInfo(req));
    sendSuccess(res, null, 'Email verified');
  },

  async resendVerification(req: Request, res: Response) {
    await authService.resendVerification(requireAuth(req).userId);
    sendSuccess(res, null, 'Verification email sent');
  },

  async forgotPassword(req: Request, res: Response) {
    await authService.forgotPassword(req.body.email, getClientInfo(req));
    sendSuccess(res, null, 'If an account exists for that email, a reset link has been sent');
  },

  async resetPassword(req: Request, res: Response) {
    await authService.resetPassword(req.body.token, req.body.password, getClientInfo(req));
    clearAuthCookies(res);
    sendSuccess(res, null, 'Password has been reset. Please sign in.');
  },

  async changePassword(req: Request, res: Response) {
    const auth = requireAuth(req);
    const accessToken = await authService.changePassword(
      auth,
      req.body.currentPassword,
      req.body.newPassword,
      getClientInfo(req),
    );
    res.cookie(COOKIE_NAMES.accessToken, accessToken, {
      httpOnly: true,
      secure: env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: env.ACCESS_TOKEN_TTL_MINUTES * 60_000,
      ...(env.COOKIE_DOMAIN ? { domain: env.COOKIE_DOMAIN } : {}),
    });
    sendSuccess(res, null, 'Password changed. Other sessions have been signed out.');
  },

  async listSessions(req: Request, res: Response) {
    noStore(res);
    sendSuccess(res, await authService.listSessions(requireAuth(req)), 'Active sessions');
  },

  async revokeSession(req: Request, res: Response) {
    const { current } = await authService.revokeSession(
      requireAuth(req),
      param(req, 'sessionId'),
      getClientInfo(req),
    );
    if (current) clearAuthCookies(res);
    sendSuccess(res, { current }, 'Session revoked');
  },

  async revokeOtherSessions(req: Request, res: Response) {
    const count = await authService.revokeOtherSessions(requireAuth(req), getClientInfo(req));
    sendSuccess(res, { revoked: count }, 'Other sessions revoked');
  },
};
