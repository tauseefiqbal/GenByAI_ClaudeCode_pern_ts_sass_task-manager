import type { ErrorRequestHandler, RequestHandler } from 'express';
import { Prisma } from '@prisma/client';
import { ZodError } from 'zod';
import type { ApiErrorBody } from '@keystone/shared';
import { logger } from '@/config/logger';
import { AppError, NotFoundError } from '@/errors/AppError';
import { zodIssuesToFieldErrors } from '@/utils/zod';

export const notFoundHandler: RequestHandler = (req, _res, next) => {
  next(new NotFoundError(`Route ${req.method} ${req.path}`));
};

function normalize(err: unknown): AppError {
  if (err instanceof AppError) return err;
  if (err instanceof ZodError) {
    return new AppError(422, 'Validation failed', 'VALIDATION_ERROR', zodIssuesToFieldErrors(err));
  }
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    switch (err.code) {
      case 'P2002':
        return new AppError(409, 'A record with these details already exists', 'CONFLICT');
      case 'P2025':
        return new AppError(404, 'Resource not found', 'NOT_FOUND');
      case 'P2003':
        return new AppError(409, 'Operation violates a data relationship', 'RELATION_CONFLICT');
      default:
        break;
    }
  }
  if (typeof err === 'object' && err !== null && 'type' in err) {
    const type = (err as { type?: string }).type;
    if (type === 'entity.parse.failed')
      return new AppError(400, 'Malformed JSON body', 'INVALID_JSON');
    if (type === 'entity.too.large')
      return new AppError(413, 'Request body too large', 'PAYLOAD_TOO_LARGE');
  }
  return new AppError(500, 'An unexpected error occurred', 'INTERNAL_ERROR');
}

/** Central error handler: consistent JSON shape, no stack traces or internals leaked to clients. */
export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  const appError = normalize(err);
  if (appError.statusCode >= 500) {
    logger.error({ err, requestId: req.id, path: req.path }, 'Unhandled error');
  }
  if (res.headersSent) return;
  const body: ApiErrorBody & { details?: Record<string, unknown> } = {
    success: false,
    message: appError.message,
    code: appError.code,
    errors: appError.errors,
    requestId: String(req.id),
    ...(appError.details ? { details: appError.details } : {}),
  };
  res.status(appError.statusCode).json(body);
};
