import type { Request, Response } from 'express';
import { getQuery } from '@/middlewares/validate';
import { getClientInfo, requireAuth, requireTenant } from '@/utils/request';
import { sendPaginated, sendSuccess } from '@/utils/response';
import { billingService } from './billing.service';
import { webhookService } from './webhook.service';

export const billingController = {
  async plans(_req: Request, res: Response) {
    res.setHeader('Cache-Control', 'public, max-age=300');
    sendSuccess(res, await billingService.listPlans(), 'Plans');
  },

  async subscription(req: Request, res: Response) {
    sendSuccess(
      res,
      await billingService.getSubscription(requireTenant(req).organizationId),
      'Subscription',
    );
  },

  async payments(req: Request, res: Response) {
    const { page, pageSize } = getQuery<{ page: number; pageSize: number }>(req);
    const { items, meta } = await billingService.listPayments(
      requireTenant(req).organizationId,
      page,
      pageSize,
    );
    sendPaginated(res, items, meta, 'Billing history');
  },

  async startTrial(req: Request, res: Response) {
    const dto = await billingService.startTrial(
      requireTenant(req).organizationId,
      requireAuth(req).userId,
      req.body.planCode,
      getClientInfo(req),
    );
    sendSuccess(res, dto, 'Trial started');
  },

  async checkout(req: Request, res: Response) {
    const auth = requireAuth(req);
    const result = await billingService.createCheckout(
      requireTenant(req).organizationId,
      auth,
      req.body.planCode,
      req.body.interval,
    );
    sendSuccess(res, result, 'Checkout session created');
  },

  async changePlan(req: Request, res: Response) {
    const dto = await billingService.changePlan(
      requireTenant(req).organizationId,
      requireAuth(req).userId,
      req.body.planCode,
      req.body.interval,
      getClientInfo(req),
    );
    sendSuccess(res, dto, 'Plan updated');
  },

  async cancel(req: Request, res: Response) {
    const dto = await billingService.cancel(
      requireTenant(req).organizationId,
      requireAuth(req).userId,
      getClientInfo(req),
    );
    sendSuccess(res, dto, 'Subscription canceled');
  },

  async resume(req: Request, res: Response) {
    const dto = await billingService.resume(
      requireTenant(req).organizationId,
      requireAuth(req).userId,
      getClientInfo(req),
    );
    sendSuccess(res, dto, 'Subscription resumed');
  },

  async portal(req: Request, res: Response) {
    const result = await billingService.createPortalSession(requireTenant(req).organizationId);
    sendSuccess(res, result, 'Billing portal session created');
  },

  async webhook(req: Request, res: Response) {
    const result = await webhookService.handle(req.body, req.get('stripe-signature'));
    res.status(200).json({ received: true, ...result });
  },
};
