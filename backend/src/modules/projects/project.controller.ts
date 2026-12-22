import type { Request, Response } from 'express';
import { getQuery } from '@/middlewares/validate';
import { getClientInfo, param, requireAuth, requireTenant } from '@/utils/request';
import { sendCreated, sendPaginated, sendSuccess } from '@/utils/response';
import type { ListProjectsQuery } from './project.schemas';
import { projectService } from './project.service';

export const projectController = {
  async list(req: Request, res: Response) {
    const { items, meta } = await projectService.list(
      requireTenant(req),
      getQuery<ListProjectsQuery>(req),
    );
    sendPaginated(res, items, meta, 'Projects');
  },
  async get(req: Request, res: Response) {
    sendSuccess(
      res,
      await projectService.get(requireTenant(req), param(req, 'projectId')),
      'Project',
    );
  },
  async create(req: Request, res: Response) {
    const dto = await projectService.create(
      requireTenant(req),
      requireAuth(req).userId,
      req.body,
      getClientInfo(req),
    );
    sendCreated(res, dto, 'Project created');
  },
  async update(req: Request, res: Response) {
    const dto = await projectService.update(
      requireTenant(req),
      requireAuth(req).userId,
      param(req, 'projectId'),
      req.body,
      getClientInfo(req),
    );
    sendSuccess(res, dto, 'Project updated');
  },
  async remove(req: Request, res: Response) {
    await projectService.remove(
      requireTenant(req),
      requireAuth(req).userId,
      param(req, 'projectId'),
      getClientInfo(req),
    );
    sendSuccess(res, null, 'Project deleted');
  },
  async exportCsv(req: Request, res: Response) {
    const csv = await projectService.exportCsv(
      requireTenant(req),
      requireAuth(req).userId,
      getQuery<ListProjectsQuery>(req),
      getClientInfo(req),
    );
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="projects-${new Date().toISOString().slice(0, 10)}.csv"`,
    );
    res.setHeader('Cache-Control', 'no-store');
    res.send(csv);
  },
};
