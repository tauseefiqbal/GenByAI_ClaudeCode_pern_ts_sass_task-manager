import type { Request, Response } from 'express';
import { clearAuthCookies } from '@/utils/cookies';
import { getClientInfo, requireAuth } from '@/utils/request';
import { sendSuccess } from '@/utils/response';
import { userService } from './user.service';

export const userController = {
  async updateProfile(req: Request, res: Response) {
    sendSuccess(
      res,
      await userService.updateProfile(requireAuth(req).userId, req.body, getClientInfo(req)),
      'Profile updated',
    );
  },
  async getPreferences(req: Request, res: Response) {
    sendSuccess(res, await userService.getPreferences(requireAuth(req).userId), 'Preferences');
  },
  async updatePreferences(req: Request, res: Response) {
    sendSuccess(
      res,
      await userService.updatePreferences(requireAuth(req).userId, req.body),
      'Preferences updated',
    );
  },
  async deactivate(req: Request, res: Response) {
    await userService.deactivate(
      requireAuth(req).userId,
      req.body.password,
      req.body.reason,
      getClientInfo(req),
    );
    clearAuthCookies(res);
    sendSuccess(res, null, 'Account deactivated');
  },
};
