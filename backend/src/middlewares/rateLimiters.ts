import { rateLimit, ipKeyGenerator, type Options } from 'express-rate-limit';
import { isTest } from '@/config/env';
import type { ApiErrorBody } from '@keystone/shared';

const handler: Options['handler'] = (req, res, _next, options) => {
  const body: ApiErrorBody = {
    success: false,
    message: 'Too many requests, please try again later',
    code: 'RATE_LIMITED',
    errors: [],
    requestId: String(req.id),
  };
  res.status(options.statusCode).json(body);
};

const common: Partial<Options> = {
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler,
  skip: () => isTest,
};

/** Broad per-IP ceiling for the whole API. In-memory store: use a shared store when scaling out. */
export const apiLimiter = rateLimit({ ...common, windowMs: 15 * 60 * 1000, limit: 1000 });

/** Credential endpoints: keyed by IP + submitted email to slow credential stuffing. */
export const authLimiter = rateLimit({
  ...common,
  windowMs: 15 * 60 * 1000,
  limit: 20,
  keyGenerator: (req) => {
    const email =
      typeof req.body?.email === 'string' ? req.body.email.toLowerCase().slice(0, 320) : '';
    return `${ipKeyGenerator(req.ip ?? '')}:${email}`;
  },
});

/** Email-sending endpoints (forgot password, resend verification, invitations). */
export const emailLimiter = rateLimit({ ...common, windowMs: 60 * 60 * 1000, limit: 10 });
