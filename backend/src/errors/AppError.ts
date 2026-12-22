import type { ApiFieldError } from '@keystone/shared';

/** Base class for expected (operational) errors that map to a specific HTTP response. */
export class AppError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string,
    public readonly code: string,
    public readonly errors: ApiFieldError[] = [],
    public readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = new.target.name;
  }
}

export class BadRequestError extends AppError {
  constructor(message = 'Bad request', code = 'BAD_REQUEST', errors: ApiFieldError[] = []) {
    super(400, message, code, errors);
  }
}

export class ValidationError extends AppError {
  constructor(errors: ApiFieldError[], message = 'Validation failed') {
    super(422, message, 'VALIDATION_ERROR', errors);
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = 'Authentication required', code = 'UNAUTHORIZED') {
    super(401, message, code);
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'You do not have permission to perform this action', code = 'FORBIDDEN') {
    super(403, message, code);
  }
}

export class NotFoundError extends AppError {
  constructor(resource = 'Resource') {
    super(404, `${resource} not found`, 'NOT_FOUND');
  }
}

export class ConflictError extends AppError {
  constructor(message: string, code = 'CONFLICT', details?: Record<string, unknown>) {
    super(409, message, code, [], details);
  }
}

export class PaymentRequiredError extends AppError {
  constructor(message: string, code = 'PLAN_LIMIT_REACHED', details?: Record<string, unknown>) {
    super(402, message, code, [], details);
  }
}

export class TooManyRequestsError extends AppError {
  constructor(message = 'Too many requests, please try again later') {
    super(429, message, 'RATE_LIMITED');
  }
}

export class ServiceUnavailableError extends AppError {
  constructor(message: string, code = 'SERVICE_UNAVAILABLE') {
    super(503, message, code);
  }
}
