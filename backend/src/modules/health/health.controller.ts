import type { Request, Response } from 'express';
import { prisma } from '@/config/prisma';

const startedAt = Date.now();

export const healthController = {
  /** Liveness: the process is up. */
  live(_req: Request, res: Response) {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      success: true,
      message: 'ok',
      data: { status: 'ok', uptimeSeconds: Math.round((Date.now() - startedAt) / 1000) },
    });
  },

  /** Readiness: dependencies (database) are reachable. */
  async ready(_req: Request, res: Response) {
    res.setHeader('Cache-Control', 'no-store');
    const t0 = Date.now();
    try {
      await prisma.$queryRaw`SELECT 1`;
      res.json({
        success: true,
        message: 'ready',
        data: { status: 'ready', database: { status: 'up', latencyMs: Date.now() - t0 } },
      });
    } catch {
      res
        .status(503)
        .json({ success: false, message: 'Database unavailable', code: 'NOT_READY', errors: [] });
    }
  },
};
