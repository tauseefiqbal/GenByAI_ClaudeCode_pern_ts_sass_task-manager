import { pinoHttp } from 'pino-http';
import { logger } from '@/config/logger';

export const httpLogger = pinoHttp({
  logger,
  genReqId: (req) => (req as unknown as { id: string }).id,
  customLogLevel: (_req, res, err) => {
    if (err || res.statusCode >= 500) return 'error';
    if (res.statusCode >= 400) return 'warn';
    return 'info';
  },
  // Keep request logs compact and free of bodies / cookies.
  serializers: {
    req: (req: { id: string; method: string; url: string }) => ({
      id: req.id,
      method: req.method,
      url: req.url?.split('?')[0],
    }),
    res: (res: { statusCode: number }) => ({ statusCode: res.statusCode }),
  },
  autoLogging: { ignore: (req) => req.url?.startsWith('/api/v1/health') ?? false },
});
