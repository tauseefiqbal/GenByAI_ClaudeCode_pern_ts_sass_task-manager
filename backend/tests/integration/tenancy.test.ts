import { beforeAll, describe, expect, it } from 'vitest';
import { createOrg, registerUser, type RegisteredUser } from '../helpers/api';

/** Proves that tenant boundaries are enforced server-side regardless of IDs supplied by the client. */
describe('Tenant isolation', () => {
  let alice: RegisteredUser;
  let bob: RegisteredUser;
  let aliceOrg: { id: string };
  let bobOrg: { id: string };
  let aliceProjectId: string;

  beforeAll(async () => {
    alice = await registerUser({ verify: true });
    bob = await registerUser({ verify: true });
    aliceOrg = await createOrg(alice, 'Alice Industries');
    bobOrg = await createOrg(bob, 'Bob Holdings');
    const p = await alice.client
      .post(`/organizations/${aliceOrg.id}/projects`, { name: 'Secret project' })
      .expect(201);
    aliceProjectId = p.body.data.id;
  });

  it('hides other organizations entirely (404, not 403)', async () => {
    for (const path of [
      '',
      '/dashboard',
      '/members',
      '/projects',
      '/invitations',
      '/billing/subscription',
    ]) {
      const res = await bob.client.get(`/organizations/${aliceOrg.id}${path}`);
      expect(res.status, path).toBe(404);
    }
  });

  it("cannot read another tenant's project by id, even through its own organization", async () => {
    expect(
      (await bob.client.get(`/organizations/${aliceOrg.id}/projects/${aliceProjectId}`)).status,
    ).toBe(404);
    expect(
      (await bob.client.get(`/organizations/${bobOrg.id}/projects/${aliceProjectId}`)).status,
    ).toBe(404);
  });

  it("cannot modify or delete another tenant's project via ID manipulation", async () => {
    const patch = await bob.client.patch(`/organizations/${bobOrg.id}/projects/${aliceProjectId}`, {
      name: 'pwned',
    });
    expect(patch.status).toBe(404);
    const del = await bob.client.delete(`/organizations/${bobOrg.id}/projects/${aliceProjectId}`);
    expect(del.status).toBe(404);
    const still = await alice.client
      .get(`/organizations/${aliceOrg.id}/projects/${aliceProjectId}`)
      .expect(200);
    expect(still.body.data.name).toBe('Secret project');
  });

  it('never leaks foreign records into list results', async () => {
    const list = await bob.client
      .get(`/organizations/${bobOrg.id}/projects?search=Secret`)
      .expect(200);
    expect(list.body.data).toHaveLength(0);
    expect(list.body.meta.total).toBe(0);
  });

  it('cannot invite into, update or delete a foreign organization', async () => {
    expect(
      (
        await bob.client.post(`/organizations/${aliceOrg.id}/invitations`, {
          email: 'x@example.test',
          role: 'MEMBER',
        })
      ).status,
    ).toBe(404);
    expect(
      (await bob.client.patch(`/organizations/${aliceOrg.id}`, { name: 'Taken over' })).status,
    ).toBe(404);
    expect(
      (
        await bob.client.delete(`/organizations/${aliceOrg.id}`, {
          confirmName: 'Alice Industries',
        })
      ).status,
    ).toBe(404);
  });

  it('rejects malformed organization ids before touching the database', async () => {
    const res = await alice.client.get('/organizations/not-a-uuid/projects');
    expect(res.status).toBe(422);
    expect(res.body.code).toBe('VALIDATION_ERROR');
  });

  it('only lists organizations the caller belongs to', async () => {
    const mine = await bob.client.get('/organizations').expect(200);
    const ids = mine.body.data.map((m: { organizationId: string }) => m.organizationId);
    expect(ids).toContain(bobOrg.id);
    expect(ids).not.toContain(aliceOrg.id);
  });

  it('rejects setting a foreign organization as default', async () => {
    const res = await bob.client.patch('/users/me/preferences', {
      defaultOrganizationId: aliceOrg.id,
    });
    expect(res.status).toBe(404);
  });
});
