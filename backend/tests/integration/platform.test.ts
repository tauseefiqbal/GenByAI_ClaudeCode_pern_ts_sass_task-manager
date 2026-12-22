import { beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import {
  API,
  TestClient,
  app,
  createOrg,
  prisma,
  registerUser,
  type RegisteredUser,
} from '../helpers/api';

describe('API conventions, notifications, organizations and admin', () => {
  let user: RegisteredUser;

  beforeAll(async () => {
    user = await registerUser({ verify: true });
  });

  it('returns a consistent error envelope with a request id', async () => {
    const res = await request(app).get(`${API}/does-not-exist`);
    expect(res.body).toMatchObject({ success: false, code: expect.any(String), errors: [] });
    expect(res.headers['x-request-id']).toBeTruthy();
    expect(res.body.requestId).toBe(res.headers['x-request-id']);
  });

  it('rejects malformed JSON with 400', async () => {
    const client = new TestClient();
    const token = await client.ensureCsrf();
    const res = await client.agent
      .post(`${API}/auth/login`)
      .set('x-csrf-token', token)
      .set('content-type', 'application/json')
      .send('{"email":');
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('INVALID_JSON');
  });

  it('sets security headers and hides the framework', async () => {
    const res = await request(app).get(`${API}/health`);
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['content-security-policy']).toContain("default-src 'none'");
  });

  it('only allows configured CORS origins', async () => {
    const ok = await request(app).get(`${API}/health`).set('Origin', 'http://localhost:5173');
    expect(ok.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    expect(ok.headers['access-control-allow-credentials']).toBe('true');
    const evil = await request(app).get(`${API}/health`).set('Origin', 'https://evil.example');
    expect(evil.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('reports readiness including the database', async () => {
    const res = await request(app).get(`${API}/health/ready`).expect(200);
    expect(res.body.data.database.status).toBe('up');
  });

  it('paginates, filters, sorts and searches projects', async () => {
    const org = await createOrg(user, 'List Co');
    await user.client
      .post(`/organizations/${org.id}/projects`, {
        name: 'Alpha',
        priority: 'LOW',
        status: 'ACTIVE',
      })
      .expect(201);
    await user.client
      .post(`/organizations/${org.id}/projects`, { name: 'Bravo', priority: 'HIGH' })
      .expect(201);
    await user.client
      .post(`/organizations/${org.id}/projects`, {
        name: 'Charlie',
        priority: 'URGENT',
        status: 'ACTIVE',
      })
      .expect(201);

    const page = await user.client
      .get(`/organizations/${org.id}/projects?page=1&pageSize=2&sortBy=name&sortOrder=asc`)
      .expect(200);
    expect(page.body.data.map((p: { name: string }) => p.name)).toEqual(['Alpha', 'Bravo']);
    expect(page.body.meta).toEqual({ page: 1, pageSize: 2, total: 3, totalPages: 2 });

    const active = await user.client
      .get(`/organizations/${org.id}/projects?status=ACTIVE`)
      .expect(200);
    expect(active.body.meta.total).toBe(2);
    const search = await user.client
      .get(`/organizations/${org.id}/projects?search=char`)
      .expect(200);
    expect(search.body.data[0].name).toBe('Charlie');

    const badSort = await user.client.get(`/organizations/${org.id}/projects?sortBy=passwordHash`);
    expect(badSort.status).toBe(422);
    const tooBig = await user.client.get(`/organizations/${org.id}/projects?pageSize=1000`);
    expect(tooBig.status).toBe(422);
  });

  it('validates project dates and soft-deletes', async () => {
    const org = await createOrg(user, 'Dates Co');
    const bad = await user.client.post(`/organizations/${org.id}/projects`, {
      name: 'Late',
      startDate: '2026-05-10',
      dueDate: '2026-05-01',
    });
    expect(bad.status).toBe(422);
    const p = await user.client
      .post(`/organizations/${org.id}/projects`, { name: 'Gone soon' })
      .expect(201);
    await user.client.delete(`/organizations/${org.id}/projects/${p.body.data.id}`).expect(200);
    expect(
      (await user.client.get(`/organizations/${org.id}/projects/${p.body.data.id}`)).status,
    ).toBe(404);
    const row = await prisma.project.findUniqueOrThrow({ where: { id: p.body.data.id } });
    expect(row.deletedAt).not.toBeNull();
  });

  it('serves a tenant dashboard', async () => {
    const org = await createOrg(user, 'Dash Co');
    await user.client
      .post(`/organizations/${org.id}/projects`, { name: 'Dash project', status: 'ACTIVE' })
      .expect(201);
    const res = await user.client.get(`/organizations/${org.id}/dashboard`).expect(200);
    expect(res.body.data.counts).toMatchObject({ members: 1, projects: 1, activeProjects: 1 });
    expect(res.body.data.planCode).toBe('FREE');
  });

  it('manages user-scoped notifications', async () => {
    const other = await registerUser();
    const list = await user.client.get('/notifications').expect(200);
    expect(list.body.data.length).toBeGreaterThan(0);
    expect(list.body.meta.unreadCount).toBeGreaterThan(0);
    const id = list.body.data[0].id as string;

    expect((await other.client.post(`/notifications/${id}/read`)).status).toBe(404);
    expect((await other.client.delete(`/notifications/${id}`)).status).toBe(404);

    await user.client.post(`/notifications/${id}/read`).expect(200);
    await user.client.post('/notifications/read-all').expect(200);
    const count = await user.client.get('/notifications/unread-count').expect(200);
    expect(count.body.data.count).toBe(0);
    const unread = await user.client.get('/notifications?unread=true').expect(200);
    expect(unread.body.data).toHaveLength(0);
  });

  it('updates profile and preferences with validation', async () => {
    const res = await user.client
      .patch('/users/me', { firstName: 'Grace', jobTitle: 'CTO' })
      .expect(200);
    expect(res.body.data.fullName).toBe('Grace User');
    expect(
      (await user.client.patch('/users/me', { avatarUrl: 'javascript:alert(1)' })).status,
    ).toBe(422);
    const prefs = await user.client
      .patch('/users/me/preferences', { theme: 'DARK', timezone: 'Europe/Berlin' })
      .expect(200);
    expect(prefs.body.data).toMatchObject({ theme: 'DARK', timezone: 'Europe/Berlin' });
    expect(
      (await user.client.patch('/users/me/preferences', { timezone: 'Mars/Olympus' })).status,
    ).toBe(422);
  });

  it('transfers ownership and soft-deletes organizations with name confirmation', async () => {
    const org = await createOrg(user, 'Delete Me');
    expect(
      (await user.client.delete(`/organizations/${org.id}`, { confirmName: 'wrong' })).status,
    ).toBe(400);
    await user.client.delete(`/organizations/${org.id}`, { confirmName: 'Delete Me' }).expect(200);
    expect((await user.client.get(`/organizations/${org.id}`)).status).toBe(404);
    const row = await prisma.organization.findUniqueOrThrow({ where: { id: org.id } });
    expect(row.deletedAt).not.toBeNull();
  });

  it('allows a SUPER_ADMIN to administer the platform and permissions', async () => {
    const admin = await registerUser({ verify: true });
    await prisma.user.update({ where: { id: admin.id }, data: { platformRole: 'SUPER_ADMIN' } });
    const stats = await admin.client.get('/admin/stats').expect(200);
    expect(stats.body.data.users).toBeGreaterThan(0);
    const users = await admin.client.get('/admin/users?pageSize=5').expect(200);
    expect(users.body.meta.pageSize).toBe(5);

    const roles = await admin.client.get('/roles').expect(200);
    const owner = roles.body.data.find((r: { key: string }) => r.key === 'OWNER');
    const viewer = roles.body.data.find((r: { key: string }) => r.key === 'VIEWER');
    const locked = await admin.client.put(`/admin/roles/${owner.id}/permissions`, {
      permissions: ['projects:read'],
    });
    expect(locked.status).toBe(400);
    const updated = await admin.client
      .put(`/admin/roles/${viewer.id}/permissions`, { permissions: [...viewer.permissions] })
      .expect(200);
    expect(updated.body.data.permissions).toEqual([...viewer.permissions].sort());

    const victim = await registerUser();
    await admin.client
      .patch(`/admin/users/${victim.id}/status`, { status: 'DEACTIVATED' })
      .expect(200);
    expect((await victim.client.get('/auth/me')).status).toBe(401);
  });
});
