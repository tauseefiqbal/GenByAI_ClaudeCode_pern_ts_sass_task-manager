import type { ZodError } from 'zod';
import type { ApiFieldError } from '@keystone/shared';

export function zodIssuesToFieldErrors(error: ZodError): ApiFieldError[] {
  return error.issues.map((issue) => ({
    path: issue.path.map(String).join('.'),
    message: issue.message,
    code: issue.code,
  }));
}
