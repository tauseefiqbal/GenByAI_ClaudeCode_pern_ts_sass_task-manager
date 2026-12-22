import request from 'supertest';
import type { Response } from 'supertest';
import { randomUUID } from 'node:crypto';
import { createApp } from '@/app';
import { prisma } from '@/config/prisma';
import { testOutbox } from '@/services/mail.service';

export const app = createApp();
export const API = '/api/v1';

type Method = 'get' | 'post' | 'patch' | 'put' | 'delete';
type PendingResponse = Promise<Response> & { expect(status: number): Promise<Response> };

/** A cookie-persisting client that transparently sends the CSRF header, like the SPA does. */
export class TestClient {
  readonly agent = request.agent(app);
  private csrf: string | null = null;

  async ensureCsrf(): Promise<string> {
    if (!this.csrf) {
      const res = await this.agent.get(`${API}/auth/csrf`).expect(200);
      this.csrf = res.body.data.csrfToken as string;
    }
    return this.csrf;
  }

  call(method: Method, path: string, body?: unknown): PendingResponse {
    const promise = (async () => {
      const token = await this.ensureCsrf();
      const req = this.agent[method](`${API}${path}`).set('x-csrf-token', token);
      return body === undefined ? await req : await req.send(body as object);
    })();
    return Object.assign(promise, {
      /** Asserts the status code, failing with the response body for easier debugging. */
      expect: (status: number) =>
        promise.then((res) => {
          if (res.status !== status) {
            throw new Error(
              `Expected ${status} from ${method.toUpperCase()} ${path}, got ${res.status}: ${JSON.stringify(res.body)}`,
            );
          }
          return res;
        }),
    });
  }

  get(path: string) {
    return this.call('get', path);
  }
  post(path: string, body?: unknown) {
    return this.call('post', path, body ?? {});
  }
  patch(path: string, body?: unknown) {
    return this.call('patch', path, body ?? {});
  }
  put(path: string, body?: unknown) {
    return this.call('put', path, body ?? {});
  }
  delete(path: string, body?: unknown) {
    return this.call('delete', path, body);
  }
}

export const PASSWORD = 'Sup3r-Secure-Pass';

export function uniqueEmail(prefix = 'user'): string {
  return `${prefix}.${randomUUID().slice(0, 8)}@example.test`;
}

export interface RegisteredUser {
  client: TestClient;
  id: string;
  email: string;
}

export async function registerUser(
  opts: { email?: string; organizationName?: string; verify?: boolean; firstName?: string } = {},
): Promise<RegisteredUser> {
  const client = new TestClient();
  const email = opts.email ?? uniqueEmail();
  const res = await client.post('/auth/register', {
    firstName: opts.firstName ?? 'Test',
    lastName: 'User',
    email,
    password: PASSWORD,
    ...(opts.organizationName ? { organizationName: opts.organizationName } : {}),
  });
  if (res.status !== 201)
    throw new Error(`register failed: ${res.status} ${JSON.stringify(res.body)}`);
  if (opts.verify) {
    await client
      .post('/auth/verify-email', { token: lastTokenFor(email, 'verify-email') })
      .expect(200);
  }
  return { client, id: res.body.data.user.id, email };
}

export async function createOrg(user: RegisteredUser, name = `Org ${randomUUID().slice(0, 6)}`) {
  const res = await user.client.post('/organizations', { name });
  if (res.status !== 201)
    throw new Error(`create org failed: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body.data as { id: string; slug: string; name: string };
}

/** Extracts the most recent token emailed to `email` for the given frontend path. */
export function lastTokenFor(
  email: string,
  pathname: 'verify-email' | 'reset-password' | 'invitations/accept',
): string {
  const mail = [...testOutbox]
    .reverse()
    .find((m) => m.to === email && m.text.includes(`/${pathname}?token=`));
  if (!mail) throw new Error(`No ${pathname} email for ${email}`);
  const match = mail.text.match(/token=([A-Za-z0-9_-]+)/);
  return match![1]!;
}

/** Invites `email` into the org with `role` and has a fresh account accept via the emailed token. */
export async function addMember(
  owner: RegisteredUser,
  orgId: string,
  role: string,
): Promise<RegisteredUser> {
  const email = uniqueEmail(role.toLowerCase());
  await owner.client.post(`/organizations/${orgId}/invitations`, { email, role }).expect(201);
  const token = lastTokenFor(email, 'invitations/accept');
  const client = new TestClient();
  const res = await client.post('/auth/register', {
    firstName: role,
    lastName: 'Member',
    email,
    password: PASSWORD,
    invitationToken: token,
  });
  if (res.status !== 201) throw new Error(`invite register failed: ${JSON.stringify(res.body)}`);
  return { client, id: res.body.data.user.id, email };
}

export async function memberIdFor(orgId: string, userId: string): Promise<string> {
  const m = await prisma.organizationMember.findUniqueOrThrow({
    where: { organizationId_userId: { organizationId: orgId, userId } },
  });
  return m.id;
}

export { prisma };
