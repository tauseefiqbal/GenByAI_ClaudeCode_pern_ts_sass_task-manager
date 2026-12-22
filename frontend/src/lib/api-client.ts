import axios, { type AxiosError, type InternalAxiosRequestConfig } from 'axios';
import type { ApiErrorBody, ApiSuccess, PaginationMeta } from '@keystone/shared';
import { env } from './env';

/**
 * Axios instance for the Keystone API.
 * - Auth uses HttpOnly cookies (`withCredentials`); no tokens are ever stored in JS or localStorage.
 * - Unsafe requests carry the CSRF token obtained from GET /auth/csrf (kept in memory only).
 * - A 401 triggers a single shared refresh attempt, then the original request is replayed.
 */
export const api = axios.create({
  baseURL: env.apiBaseUrl,
  withCredentials: true,
  timeout: 20_000,
  headers: { Accept: 'application/json' },
});

const UNSAFE = new Set(['post', 'put', 'patch', 'delete']);
const NO_REFRESH = [
  '/auth/login',
  '/auth/register',
  '/auth/refresh',
  '/auth/csrf',
  '/auth/logout',
  '/auth/reset-password',
];

let csrfToken: string | null = null;
let csrfPromise: Promise<string> | null = null;

async function fetchCsrf(): Promise<string> {
  csrfPromise ??= axios
    .get<ApiSuccess<{ csrfToken: string }>>(`${env.apiBaseUrl}/auth/csrf`, {
      withCredentials: true,
    })
    .then((res) => {
      csrfToken = res.data.data.csrfToken;
      return csrfToken;
    })
    .finally(() => {
      csrfPromise = null;
    });
  return csrfPromise;
}

api.interceptors.request.use(async (config) => {
  if (config.method && UNSAFE.has(config.method.toLowerCase())) {
    config.headers.set('x-csrf-token', csrfToken ?? (await fetchCsrf()));
  }
  return config;
});

let refreshPromise: Promise<boolean> | null = null;
function refreshSession(): Promise<boolean> {
  refreshPromise ??= api
    .post('/auth/refresh', undefined, { _skipAuthRetry: true })
    .then(() => true)
    .catch(() => false)
    .finally(() => {
      refreshPromise = null;
    });
  return refreshPromise;
}

type RetriableConfig = InternalAxiosRequestConfig & { _retried?: boolean; _csrfRetried?: boolean };

declare module 'axios' {
  interface AxiosRequestConfig {
    /** Internal: never attempt a token refresh for this request. */
    _skipAuthRetry?: boolean;
  }
}

let sessionExpiredHandler: (() => void) | null = null;
/** Registered by the app to clear cached user data when the session cannot be refreshed. */
export function onSessionExpired(handler: () => void) {
  sessionExpiredHandler = handler;
}

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError<ApiErrorBody>) => {
    const config = error.config as RetriableConfig | undefined;
    const status = error.response?.status;
    const code = error.response?.data?.code;
    if (!config) throw error;

    if (status === 403 && code === 'CSRF_INVALID' && !config._csrfRetried) {
      config._csrfRetried = true;
      csrfToken = null;
      config.headers.set('x-csrf-token', await fetchCsrf());
      return api(config);
    }

    const url = config.url ?? '';
    if (
      status === 401 &&
      !config._retried &&
      !config._skipAuthRetry &&
      !NO_REFRESH.some((p) => url.startsWith(p))
    ) {
      config._retried = true;
      const refreshed = await refreshSession();
      // Even if this tab lost a refresh race, another tab may have rotated the cookie — retry once.
      try {
        return await api(config);
      } catch (retryError) {
        if (!refreshed) sessionExpiredHandler?.();
        throw retryError;
      }
    }
    throw error;
  },
);

/** Unwraps the standard `{ success, data }` envelope. */
export async function unwrap<T>(promise: Promise<{ data: ApiSuccess<T> }>): Promise<T> {
  return (await promise).data.data;
}

export interface PageResult<T> {
  items: T[];
  meta: PaginationMeta;
}

export async function unwrapPage<T>(
  promise: Promise<{ data: ApiSuccess<T[], PaginationMeta> }>,
): Promise<PageResult<T>> {
  const body = (await promise).data;
  return { items: body.data, meta: body.meta! };
}

/** Removes empty values so they are not sent as query parameters. */
export function cleanParams<T extends object>(params: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== ''),
  ) as Partial<T>;
}
