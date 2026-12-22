import { beforeAll, describe, expect, it } from 'vitest';
import {
  TestClient,
  createOrg,
  lastTokenFor,
  registerUser,
  uniqueEmail,
  type RegisteredUser,
} from '../helpers/api';

describe('Invitations', () => {
  let owner: RegisteredUser;
  let orgId: string;

  beforeAll(async () => {
    owner = await registerUser({ verify: true });
    orgId = (await createOrg(owner, 'Invite Co')).id;
  });

  it('requires a verified email to invite', async () => {
    const unverified = await registerUser();
    const org = await createOrg(unverified);
    const res = await unverified.client.post(`/organizations/${org.id}/invitations`, {
      email: uniqueEmail(),
      role: 'MEMBER',
    });
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('EMAIL_NOT_VERIFIED');
  });

  it('previews, accepts by token for an existing account, and rejects mismatched emails', async () => {
    const invitee = await registerUser({ verify: true });
    await owner.client
      .post(`/organizations/${orgId}/invitations`, { email: invitee.email, role: 'MEMBER' })
      .expect(201);
    const dup = await owner.client.post(`/organizations/${orgId}/invitations`, {
      email: invitee.email,
      role: 'MEMBER',
    });
    expect(dup.status).toBe(409);
    const token = lastTokenFor(invitee.email, 'invitations/accept');

    const preview = await new TestClient().get(`/invitations/token/${token}`).expect(200);
    expect(preview.body.data.organization.name).toBe('Invite Co');

    const stranger = await registerUser({ verify: true });
    const mismatch = await stranger.client.post('/invitations/accept', { token });
    expect(mismatch.status).toBe(403);

    await invitee.client.post('/invitations/accept', { token }).expect(200);
    const orgs = await invitee.client.get('/organizations').expect(200);
    expect(orgs.body.data.map((o: { organizationId: string }) => o.organizationId)).toContain(
      orgId,
    );
    expect((await invitee.client.post('/invitations/accept', { token })).status).toBe(409);
  });

  it('lets a user see and decline their pending invitations', async () => {
    const invitee = await registerUser({ verify: true });
    await owner.client
      .post(`/organizations/${orgId}/invitations`, { email: invitee.email, role: 'VIEWER' })
      .expect(201);
    const mine = await invitee.client.get('/invitations').expect(200);
    expect(mine.body.data).toHaveLength(1);
    await invitee.client.post(`/invitations/${mine.body.data[0].id}/reject`).expect(200);
    expect((await invitee.client.get('/invitations')).body.data).toHaveLength(0);
  });

  it('revokes invitations so their tokens stop working', async () => {
    const email = uniqueEmail('revoked');
    const inv = await owner.client
      .post(`/organizations/${orgId}/invitations`, { email, role: 'MEMBER' })
      .expect(201);
    const token = lastTokenFor(email, 'invitations/accept');
    await owner.client
      .delete(`/organizations/${orgId}/invitations/${inv.body.data.id}`)
      .expect(200);
    const res = await new TestClient().post('/auth/register', {
      firstName: 'R',
      lastName: 'V',
      email,
      password: 'Sup3r-Secure-Pass',
      invitationToken: token,
    });
    expect(res.status).toBe(409);
  });

  it('enforces the Free plan member limit (members + pending invitations)', async () => {
    const small = await registerUser({ verify: true });
    const org = await createOrg(small);
    await small.client
      .post(`/organizations/${org.id}/invitations`, { email: uniqueEmail(), role: 'MEMBER' })
      .expect(201);
    await small.client
      .post(`/organizations/${org.id}/invitations`, { email: uniqueEmail(), role: 'MEMBER' })
      .expect(201);
    const over = await small.client.post(`/organizations/${org.id}/invitations`, {
      email: uniqueEmail(),
      role: 'MEMBER',
    });
    expect(over.status).toBe(402);
    expect(over.body.code).toBe('PLAN_LIMIT_REACHED');
  });
});
