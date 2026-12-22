import type { RequestHandler } from 'express';
import type { Permission } from '@keystone/shared';
import { ForbiddenError } from '@/errors/AppError';
import { requireAuth, requireTenant } from '@/utils/request';

/** Requires every listed permission within the current organization. */
export function requirePermission(...permissions: Permission[]): RequestHandler {
  return (req, _res, next) => {
    const tenant = requireTenant(req);
    const missing = permissions.filter((p) => !tenant.permissions.has(p));
    if (missing.length > 0) {
      return next(new ForbiddenError('You do not have permission to perform this action'));
    }
    next();
  };
}

export const requireSuperAdmin: RequestHandler = (req, _res, next) => {
  const auth = requireAuth(req);
  if (auth.platformRole !== 'SUPER_ADMIN') return next(new ForbiddenError());
  next();
};

export const requireVerifiedEmail: RequestHandler = (req, _res, next) => {
  const auth = requireAuth(req);
  if (!auth.emailVerified) {
    return next(new ForbiddenError('Please verify your email address first', 'EMAIL_NOT_VERIFIED'));
  }
  next();
};
