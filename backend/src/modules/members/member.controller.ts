import type { Request, Response } from 'express';
import { getQuery } from '@/middlewares/validate';
import { getClientInfo, param, requireAuth, requireTenant } from '@/utils/request';
import { sendPaginated, sendSuccess } from '@/utils/response';
import type { ListMembersQuery } from './member.schemas';
import { memberService } from './member.service';

export const memberController = {
  async list(req: Request, res: Response) {
    const { items, meta } = await memberService.list(
      requireTenant(req),
      getQuery<ListMembersQuery>(req),
    );
    sendPaginated(res, items, meta, 'Members');
  },
  async update(req: Request, res: Response) {
    const dto = await memberService.updateRole(
      requireTenant(req),
      requireAuth(req).userId,
      param(req, 'memberId'),
      req.body.role,
      getClientInfo(req),
    );
    sendSuccess(res, dto, 'Member role updated');
  },
  async remove(req: Request, res: Response) {
    await memberService.remove(
      requireTenant(req),
      requireAuth(req).userId,
      param(req, 'memberId'),
      getClientInfo(req),
    );
    sendSuccess(res, null, 'Member removed');
  },
};
