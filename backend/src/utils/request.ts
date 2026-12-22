import type { Request } from 'express';
import { UnauthorizedError, ForbiddenError } from '@/errors/AppError';

export interface ClientInfo {
  ipAddress: string | null;
  userAgent: string | null;
  requestId: string | null;
}

export function getClientInfo(req: Request): ClientInfo {
  return {
    ipAddress: req.ip ?? null,
    userAgent: req.get('user-agent')?.slice(0, 512) ?? null,
    requestId: req.id ? String(req.id) : null,
  };
}

/** Returns the authenticated context or throws. Use only behind `authenticate`. */
export function requireAuth(req: Request): Express.AuthContext {
  if (!req.auth) throw new UnauthorizedError();
  return req.auth;
}

/** Returns the tenant context or throws. Use only behind `loadTenant`. */
export function requireTenant(req: Request): Express.TenantContext {
  if (!req.tenant) throw new ForbiddenError('Organization context missing');
  return req.tenant;
}

/** Reads a validated route param (validated by `validate({ params })`). */
export function param(req: Request, name: string): string {
  const value = req.params[name];
  if (typeof value !== 'string') throw new Error(`Missing route param: ${name}`);
  return value;
}
