import type { Request, Response } from 'express';
import { getClientInfo, requireAuth, requireTenant } from '@/utils/request';
import { sendCreated, sendSuccess } from '@/utils/response';
import { getDashboard } from './dashboard.service';
import { organizationService } from './organization.service';

export const organizationController = {
  async listMine(req: Request, res: Response) {
    sendSuccess(
      res,
      await organizationService.listForUser(requireAuth(req).userId),
      'Organizations',
    );
  },
  async create(req: Request, res: Response) {
    const dto = await organizationService.create(
      requireAuth(req).userId,
      req.body,
      getClientInfo(req),
    );
    sendCreated(res, dto, 'Organization created');
  },
  async current(req: Request, res: Response) {
    res.setHeader('Cache-Control', 'no-store');
    sendSuccess(
      res,
      await organizationService.getCurrentMembership(requireTenant(req)),
      'Organization',
    );
  },
  async update(req: Request, res: Response) {
    const dto = await organizationService.update(
      requireTenant(req),
      requireAuth(req).userId,
      req.body,
      getClientInfo(req),
    );
    sendSuccess(res, dto, 'Organization updated');
  },
  async remove(req: Request, res: Response) {
    await organizationService.remove(
      requireTenant(req),
      requireAuth(req).userId,
      req.body.confirmName,
      getClientInfo(req),
    );
    sendSuccess(res, null, 'Organization deleted');
  },
  async transfer(req: Request, res: Response) {
    const dto = await organizationService.transferOwnership(
      requireTenant(req),
      requireAuth(req).userId,
      req.body.newOwnerUserId,
      getClientInfo(req),
    );
    sendSuccess(res, dto, 'Ownership transferred');
  },
  async leave(req: Request, res: Response) {
    await organizationService.leave(
      requireTenant(req),
      requireAuth(req).userId,
      getClientInfo(req),
    );
    sendSuccess(res, null, 'You left the organization');
  },
  async dashboard(req: Request, res: Response) {
    res.setHeader('Cache-Control', 'private, max-age=0, must-revalidate');
    sendSuccess(res, await getDashboard(requireTenant(req)), 'Dashboard');
  },
};
