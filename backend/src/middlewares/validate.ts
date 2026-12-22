import type { RequestHandler } from 'express';
import type { ZodType } from 'zod';
import { ZodError } from 'zod';
import { ValidationError } from '@/errors/AppError';
import { zodIssuesToFieldErrors } from '@/utils/zod';

interface Schemas {
  body?: ZodType;
  query?: ZodType;
  params?: ZodType;
}

/**
 * Validates and coerces request input. Unknown body keys are stripped by Zod object
 * schemas, which prevents mass-assignment of fields such as `role` or `organizationId`.
 */
export function validate(schemas: Schemas): RequestHandler {
  return (req, _res, next) => {
    try {
      if (schemas.params) Object.assign(req.params, schemas.params.parse(req.params));
      if (schemas.query) req.validatedQuery = schemas.query.parse(req.query);
      if (schemas.body) req.body = schemas.body.parse(req.body ?? {});
      next();
    } catch (error) {
      if (error instanceof ZodError)
        return next(new ValidationError(zodIssuesToFieldErrors(error)));
      next(error);
    }
  };
}

/** Typed accessor for the validated query (set by `validate({ query })`). */
export function getQuery<T>(req: { validatedQuery?: unknown }): T {
  return req.validatedQuery as T;
}
