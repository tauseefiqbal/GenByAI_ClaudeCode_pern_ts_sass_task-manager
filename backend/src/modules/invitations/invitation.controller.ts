import type { Request, Response } from 'express';
import { getQuery } from '@/middlewares/validate';
import { getClientInfo, param, requireAuth, requireTenant } from '@/utils/request';
import { sendCreated, sendSuccess } from '@/utils/response';
import { invitationService } from './invitation.service';

export const invitationController = {
  async create(req: Request, res: Response) {
    const auth = requireAuth(req);
    const dto = await invitationService.create(
      requireTenant(req),
      auth,
      req.body,
      getClientInfo(req),
    );
    sendCreated(res, dto, 'Invitation sent');
  },
  async listForOrg(req: Request, res: Response) {
    const { status } = getQuery<{ status?: 'PENDING' }>(req);
    sendSuccess(res, await invitationService.listForOrg(requireTenant(req), status), 'Invitations');
  },
  async revoke(req: Request, res: Response) {
    await invitationService.revoke(
      requireTenant(req),
      requireAuth(req).userId,
      param(req, 'invitationId'),
      getClientInfo(req),
    );
    sendSuccess(res, null, 'Invitation revoked');
  },
  async resend(req: Request, res: Response) {
    const dto = await invitationService.resend(
      requireTenant(req),
      requireAuth(req).userId,
      param(req, 'invitationId'),
      getClientInfo(req),
    );
    sendSuccess(res, dto, 'Invitation resent');
  },
  async listMine(req: Request, res: Response) {
    sendSuccess(
      res,
      await invitationService.listMine(requireAuth(req).email),
      'Your pending invitations',
    );
  },
  async preview(req: Request, res: Response) {
    res.setHeader('Cache-Control', 'no-store');
    sendSuccess(res, await invitationService.previewByToken(param(req, 'token')), 'Invitation');
  },
  async acceptByToken(req: Request, res: Response) {
    const result = await invitationService.acceptByToken(
      requireAuth(req).userId,
      req.body.token,
      getClientInfo(req),
    );
    sendSuccess(res, result, 'Invitation accepted');
  },
  async accept(req: Request, res: Response) {
    const result = await invitationService.acceptById(
      requireAuth(req),
      param(req, 'invitationId'),
      getClientInfo(req),
    );
    sendSuccess(res, result, 'Invitation accepted');
  },
  async reject(req: Request, res: Response) {
    await invitationService.reject(
      requireAuth(req),
      param(req, 'invitationId'),
      getClientInfo(req),
    );
    sendSuccess(res, null, 'Invitation declined');
  },
};
