import { afterEach, describe, expect, it, vi } from 'vitest';
import axios, { AxiosError, type AxiosAdapter, type InternalAxiosRequestConfig } from 'axios';
import { api, onSessionExpired } from '../api-client';
import { toApiError } from '../errors';

type Handler = (config: InternalAxiosRequestConfig) => { status: number; data: unknown };

/** Installs a fake transport on both the app instance and the bare axios used for CSRF. */
function mockTransport(handler: Handler) {
  const calls: InternalAxiosRequestConfig[] = [];
  const adapter: AxiosAdapter = async (config) => {
    calls.push(config);
    const { status, data } = handler(config);
    const response = { status, data, statusText: String(status), headers: {}, config };
    if (status >= 400) throw new AxiosError('fail', String(status), config, undefined, response);
    return response;
  };
  api.defaults.adapter = adapter;
  axios.defaults.adapter = adapter;
  return calls;
}

afterEach(() => vi.restoreAllMocks());

describe('api client', () => {
  it('attaches a CSRF token to unsafe requests', async () => {
    const calls = mockTransport((c) =>
      c.url?.endsWith('/auth/csrf')
        ? { status: 200, data: { data: { csrfToken: 'tok-1' } } }
        : { status: 200, data: { data: null } },
    );
    await api.post('/projects', { name: 'x' });
    const post = calls.find((c) => c.method === 'post')!;
    expect(post.headers.get('x-csrf-token')).toBe('tok-1');
    await api.get('/projects');
    expect(
      calls
        .filter((c) => c.method === 'get' && c.url === '/projects')[0]!
        .headers.get('x-csrf-token'),
    ).toBeUndefined();
  });

  it('refreshes the session once on 401 and replays the request', async () => {
    let authed = false;
    const calls = mockTransport((c) => {
      if (c.url?.endsWith('/auth/csrf')) return { status: 200, data: { data: { csrfToken: 't' } } };
      if (c.url === '/auth/refresh') {
        authed = true;
        return { status: 200, data: { data: {} } };
      }
      return authed
        ? { status: 200, data: { data: 'secret' } }
        : {
            status: 401,
            data: { success: false, message: 'expired', code: 'UNAUTHORIZED', errors: [] },
          };
    });
    const res = await api.get('/projects');
    expect(res.data.data).toBe('secret');
    expect(calls.filter((c) => c.url === '/auth/refresh')).toHaveLength(1);
  });

  it('signals session expiry when refresh fails', async () => {
    const expired = vi.fn();
    onSessionExpired(expired);
    mockTransport((c) =>
      c.url?.endsWith('/auth/csrf')
        ? { status: 200, data: { data: { csrfToken: 't' } } }
        : {
            status: 401,
            data: {
              success: false,
              message: 'Authentication required',
              code: 'UNAUTHORIZED',
              errors: [],
            },
          },
    );
    const error = await api.get('/projects').catch((e: unknown) => e);
    expect(toApiError(error)).toMatchObject({ status: 401, message: 'Authentication required' });
    expect(expired).toHaveBeenCalledTimes(1);
  });

  it('normalises network failures into friendly errors', () => {
    const err = new AxiosError('Network Error', 'ERR_NETWORK', {
      headers: {},
    } as InternalAxiosRequestConfig);
    expect(toApiError(err)).toMatchObject({ status: 0, code: 'NETWORK_ERROR' });
  });
});
