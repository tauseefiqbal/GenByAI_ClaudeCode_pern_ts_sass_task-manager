import { isAxiosError } from 'axios';
import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';
import type { ApiErrorBody } from '@keystone/shared';

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code: string,
    public readonly body?: ApiErrorBody & { details?: Record<string, unknown> },
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  if (isAxiosError<ApiErrorBody>(error)) {
    const body = error.response?.data;
    if (body && typeof body === 'object' && 'message' in body) {
      return new ApiError(body.message, error.response!.status, body.code ?? 'ERROR', body);
    }
    if (!error.response)
      return new ApiError('Unable to reach the server. Check your connection.', 0, 'NETWORK_ERROR');
    return new ApiError(
      'Something went wrong. Please try again.',
      error.response.status,
      'UNKNOWN',
    );
  }
  return new ApiError(
    error instanceof Error ? error.message : 'Something went wrong',
    0,
    'UNKNOWN',
  );
}

export function getErrorMessage(error: unknown): string {
  return toApiError(error).message;
}

/** Maps server-side field errors onto react-hook-form fields; returns true if any were applied. */
export function applyServerFieldErrors<T extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<T>,
  fields: readonly string[],
): boolean {
  const apiError = toApiError(error);
  let applied = false;
  for (const fe of apiError.body?.errors ?? []) {
    if (fields.includes(fe.path)) {
      setError(fe.path as Path<T>, { type: 'server', message: fe.message });
      applied = true;
    }
  }
  return applied;
}
