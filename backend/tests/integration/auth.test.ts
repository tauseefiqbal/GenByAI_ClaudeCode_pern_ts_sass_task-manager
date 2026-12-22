import { describe, expect, it } from 'vitest';
import request from 'supertest';
import {
  API,
  PASSWORD,
  TestClient,
  app,
  lastTokenFor,
  prisma,
  registerUser,
  uniqueEmail,
} from '../helpers/api';

function cookieValue(res: request.Response, name: string): string | undefined {
  const raw = res.headers['set-cookie'] as unknown as string[] | undefined;
  return raw
    ?.find((c) => c.startsWith(`${name}=`))
    ?.split(';')[0]
    ?.slice(name.length + 1);
}

describe('Authentication', () => {
  it('registers a user, sets HttpOnly cookies and never returns secrets', async () => {
    const client = new TestClient();
    const email = uniqueEmail('reg');
    const res = await client.post('/auth/register', {
      firstName: 'Ada',
      lastName: 'Lovelace',
      email: email.toUpperCase(),
      password: PASSWORD,
    });
    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.user.email).toBe(email); // normalised to lower-case
    expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|password_hash/);
    const cookies = (res.headers['set-cookie'] as unknown as string[]).join('\n');
    expect(cookies).toMatch(/ks_at=.*HttpOnly/);
    expect(cookies).toMatch(/ks_rt=.*Path=\/api\/v1\/auth.*HttpOnly/);

    const me = await client.get('/auth/me').expect(200);
    expect(me.body.data.user.emailVerified).toBe(false);
    expect(me.body.data.memberships).toEqual([]);
  });

  it('ignores mass-assigned privileged fields on registration', async () => {
    const client = new TestClient();
    const res = await client.post('/auth/register', {
      firstName: 'Eve',
      lastName: 'Attacker',
      email: uniqueEmail('mass'),
      password: PASSWORD,
      platformRole: 'SUPER_ADMIN',
      emailVerifiedAt: new Date().toISOString(),
      status: 'ACTIVE',
    });
    expect(res.status).toBe(201);
    expect(res.body.data.user.platformRole).toBe('USER');
    expect(res.body.data.user.emailVerified).toBe(false);
  });

  it('rejects duplicate emails and weak passwords', async () => {
    const { email } = await registerUser();
    const dup = await new TestClient().post('/auth/register', {
      firstName: 'A',
      lastName: 'B',
      email,
      password: PASSWORD,
    });
    expect(dup.status).toBe(409);
    expect(dup.body.code).toBe('EMAIL_IN_USE');

    const weak = await new TestClient().post('/auth/register', {
      firstName: 'A',
      lastName: 'B',
      email: uniqueEmail(),
      password: 'short',
    });
    expect(weak.status).toBe(422);
    expect(weak.body.errors.some((e: { path: string }) => e.path === 'password')).toBe(true);
  });

  it('requires a CSRF token for state-changing requests', async () => {
    const res = await request(app)
      .post(`${API}/auth/login`)
      .send({ email: 'x@example.test', password: 'whatever' });
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('CSRF_INVALID');
  });

  it('logs in with valid credentials and uses a generic error otherwise', async () => {
    const { email } = await registerUser();
    const client = new TestClient();
    const bad = await client.post('/auth/login', { email, password: 'wrong-password-1' });
    expect(bad.status).toBe(401);
    expect(bad.body.code).toBe('INVALID_CREDENTIALS');
    const unknown = await client.post('/auth/login', {
      email: uniqueEmail('nobody'),
      password: 'wrong-password-1',
    });
    expect(unknown.status).toBe(401);
    expect(unknown.body.message).toBe(bad.body.message);

    await client.post('/auth/login', { email, password: PASSWORD }).expect(200);
    await client.get('/auth/me').expect(200);
  });

  it('locks the account after repeated failed logins', async () => {
    const { email } = await registerUser();
    const client = new TestClient();
    for (let i = 0; i < 5; i += 1)
      await client.post('/auth/login', { email, password: 'wrong-password-1' });
    const locked = await client.post('/auth/login', { email, password: PASSWORD });
    expect(locked.status).toBe(401);
    expect(locked.body.code).toBe('ACCOUNT_LOCKED');
  });

  it('rejects requests without a valid access token', async () => {
    const res = await request(app).get(`${API}/auth/me`);
    expect(res.status).toBe(401);
    const forged = await request(app)
      .get(`${API}/auth/me`)
      .set('Cookie', 'ks_at=eyJhbGciOiJub25lIn0.e30.');
    expect(forged.status).toBe(401);
  });

  it('rotates refresh tokens and revokes the session when an old token is replayed', async () => {
    const client = new TestClient();
    const email = uniqueEmail('rot');
    const reg = await client.post('/auth/register', {
      firstName: 'R',
      lastName: 'T',
      email,
      password: PASSWORD,
    });
    const firstRefresh = cookieValue(reg, 'ks_rt')!;

    const refreshed = await client.post('/auth/refresh').expect(200);
    const secondRefresh = cookieValue(refreshed, 'ks_rt')!;
    expect(secondRefresh).toBeTruthy();
    expect(secondRefresh).not.toBe(firstRefresh);

    // Simulate a replay well after the grace window.
    await prisma.refreshToken.updateMany({
      where: { usedAt: { not: null }, session: { user: { email } } },
      data: { usedAt: new Date(Date.now() - 60_000) },
    });
    const attacker = new TestClient();
    await attacker.ensureCsrf();
    const replay = await attacker.agent
      .post(`${API}/auth/refresh`)
      .set('x-csrf-token', await attacker.ensureCsrf())
      .set('Cookie', `ks_rt=${firstRefresh}`);
    expect(replay.status).toBe(401);

    // The legitimate session is now revoked as a precaution.
    const after = await client.get('/auth/me');
    expect(after.status).toBe(401);
    const user = await prisma.user.findUniqueOrThrow({ where: { email } });
    const sessions = await prisma.session.findMany({ where: { userId: user.id } });
    expect(sessions.every((s) => s.revokedReason === 'refresh_token_reuse')).toBe(true);
    const notes = await prisma.notification.count({
      where: { userId: user.id, category: 'SECURITY' },
    });
    expect(notes).toBeGreaterThan(0);
  });

  it('logs out and invalidates the session server-side', async () => {
    const { client } = await registerUser();
    await client.post('/auth/logout').expect(200);
    expect((await client.get('/auth/me')).status).toBe(401);
  });

  it('verifies email with a single-use token', async () => {
    const { client, email } = await registerUser();
    const token = lastTokenFor(email, 'verify-email');
    await client.post('/auth/verify-email', { token }).expect(200);
    const me = await client.get('/auth/me');
    expect(me.body.data.user.emailVerified).toBe(true);
    const reuse = await client.post('/auth/verify-email', { token });
    expect(reuse.status).toBe(400);
  });

  it('resets a forgotten password and signs out all sessions', async () => {
    const { client, email } = await registerUser();
    const anon = new TestClient();
    const forgot = await anon.post('/auth/forgot-password', { email });
    expect(forgot.status).toBe(200);
    // Unknown emails get the same response (no enumeration).
    const unknown = await anon.post('/auth/forgot-password', { email: uniqueEmail('ghost') });
    expect(unknown.status).toBe(200);
    expect(unknown.body.message).toBe(forgot.body.message);

    const token = lastTokenFor(email, 'reset-password');
    await anon.post('/auth/reset-password', { token, password: 'Brand-New-Pass-42' }).expect(200);
    expect((await client.get('/auth/me')).status).toBe(401);
    await anon.post('/auth/login', { email, password: PASSWORD }).expect(401);
    await anon.post('/auth/login', { email, password: 'Brand-New-Pass-42' }).expect(200);
    expect(
      (await anon.post('/auth/reset-password', { token, password: 'Another-Pass-99' })).status,
    ).toBe(400);
  });

  it('changes password, keeps the current session and revokes others', async () => {
    const { client, email } = await registerUser();
    const other = new TestClient();
    await other.post('/auth/login', { email, password: PASSWORD }).expect(200);

    const wrong = await client.post('/auth/change-password', {
      currentPassword: 'nope-nope-1',
      newPassword: 'Changed-Pass-123',
    });
    expect(wrong.status).toBe(400);
    await client
      .post('/auth/change-password', { currentPassword: PASSWORD, newPassword: 'Changed-Pass-123' })
      .expect(200);
    await client.get('/auth/me').expect(200);
    expect((await other.get('/auth/me')).status).toBe(401);
  });

  it('lists and revokes sessions belonging only to the caller', async () => {
    const a = await registerUser();
    const b = await registerUser();
    const list = await a.client.get('/auth/sessions').expect(200);
    expect(list.body.data).toHaveLength(1);
    expect(list.body.data[0].current).toBe(true);
    const bSessions = await b.client.get('/auth/sessions');
    const foreign = await a.client.delete(`/auth/sessions/${bSessions.body.data[0].id}`);
    expect(foreign.status).toBe(404);
  });

  it('rolls back registration atomically when an invitation token is invalid', async () => {
    const email = uniqueEmail('atomic');
    const res = await new TestClient().post('/auth/register', {
      firstName: 'A',
      lastName: 'B',
      email,
      password: PASSWORD,
      invitationToken: 'x'.repeat(43),
    });
    expect(res.status).toBe(404);
    expect(await prisma.user.findUnique({ where: { email } })).toBeNull();
  });

  it('deactivates an account and blocks further sign-in', async () => {
    const { client, email } = await registerUser();
    await client.post('/users/me/deactivate', { password: PASSWORD }).expect(200);
    expect((await client.get('/auth/me')).status).toBe(401);
    const login = await new TestClient().post('/auth/login', { email, password: PASSWORD });
    expect(login.status).toBe(403);
    expect(login.body.code).toBe('ACCOUNT_DEACTIVATED');
  });
});
