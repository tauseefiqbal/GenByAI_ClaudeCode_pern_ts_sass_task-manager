import { beforeAll, describe, expect, it } from 'vitest';
import {
  addMember,
  createOrg,
  memberIdFor,
  registerUser,
  type RegisteredUser,
} from '../helpers/api';

describe('Role-based access control', () => {
  let owner: RegisteredUser;
  let admin: RegisteredUser;
  let manager: RegisteredUser;
  let member: RegisteredUser;
  let viewer: RegisteredUser;
  let orgId: string;

  beforeAll(async () => {
    owner = await registerUser({ verify: true });
    orgId = (await createOrg(owner, 'RBAC Co')).id;
    // Professional trial lifts the Free plan's 3-member cap for this scenario.
    await owner.client
      .post(`/organizations/${orgId}/billing/trial`, { planCode: 'PROFESSIONAL' })
      .expect(200);
    admin = await addMember(owner, orgId, 'ADMIN');
    manager = await addMember(owner, orgId, 'MANAGER');
    member = await addMember(owner, orgId, 'MEMBER');
    viewer = await addMember(owner, orgId, 'VIEWER');
  });

  it('exposes the effective role and permissions for the current organization', async () => {
    const res = await viewer.client.get(`/organizations/${orgId}`).expect(200);
    expect(res.body.data.role).toBe('VIEWER');
    expect(res.body.data.permissions).toContain('projects:read');
    expect(res.body.data.permissions).not.toContain('projects:create');
  });

  it('lets viewers read but not write', async () => {
    await viewer.client.get(`/organizations/${orgId}/projects`).expect(200);
    const create = await viewer.client.post(`/organizations/${orgId}/projects`, { name: 'Nope' });
    expect(create.status).toBe(403);
    expect(
      (
        await viewer.client.post(`/organizations/${orgId}/invitations`, {
          email: 'v@example.test',
          role: 'VIEWER',
        })
      ).status,
    ).toBe(403);
    expect((await viewer.client.get(`/organizations/${orgId}/billing/subscription`)).status).toBe(
      403,
    );
  });

  it('lets members edit only the projects they created', async () => {
    const mine = await member.client
      .post(`/organizations/${orgId}/projects`, { name: 'Member project' })
      .expect(201);
    await member.client
      .patch(`/organizations/${orgId}/projects/${mine.body.data.id}`, { status: 'ACTIVE' })
      .expect(200);
    const others = await manager.client
      .post(`/organizations/${orgId}/projects`, { name: 'Manager project' })
      .expect(201);
    const denied = await member.client.patch(
      `/organizations/${orgId}/projects/${others.body.data.id}`,
      { name: 'hijack' },
    );
    expect(denied.status).toBe(403);
    expect(
      (await member.client.delete(`/organizations/${orgId}/projects/${mine.body.data.id}`)).status,
    ).toBe(403);
    await manager.client
      .patch(`/organizations/${orgId}/projects/${mine.body.data.id}`, { priority: 'HIGH' })
      .expect(200);
  });

  it('enforces the role hierarchy for invitations', async () => {
    const tooHigh = await manager.client.post(`/organizations/${orgId}/invitations`, {
      email: 'boss@example.test',
      role: 'ADMIN',
    });
    expect(tooHigh.status).toBe(403);
    expect(tooHigh.body.code).toBe('ROLE_HIERARCHY');
    const owner2 = await owner.client.post(`/organizations/${orgId}/invitations`, {
      email: 'owner2@example.test',
      role: 'OWNER',
    });
    expect(owner2.status).toBe(422);
  });

  it('prevents changing peers, superiors or the owner', async () => {
    const ownerMemberId = await memberIdFor(orgId, owner.id);
    const adminMemberId = await memberIdFor(orgId, admin.id);
    const viewerMemberId = await memberIdFor(orgId, viewer.id);
    expect(
      (await admin.client.delete(`/organizations/${orgId}/members/${ownerMemberId}`)).status,
    ).toBe(403);
    expect(
      (
        await admin.client.patch(`/organizations/${orgId}/members/${adminMemberId}`, {
          role: 'VIEWER',
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await manager.client.patch(`/organizations/${orgId}/members/${viewerMemberId}`, {
          role: 'MEMBER',
        })
      ).status,
    ).toBe(403);
    const ok = await admin.client
      .patch(`/organizations/${orgId}/members/${viewerMemberId}`, { role: 'MEMBER' })
      .expect(200);
    expect(ok.body.data.role).toBe('MEMBER');
    await admin.client
      .patch(`/organizations/${orgId}/members/${viewerMemberId}`, { role: 'VIEWER' })
      .expect(200);
  });

  it('reserves deletion and ownership transfer for the owner', async () => {
    expect(
      (await admin.client.delete(`/organizations/${orgId}`, { confirmName: 'RBAC Co' })).status,
    ).toBe(403);
    expect(
      (
        await admin.client.post(`/organizations/${orgId}/transfer-ownership`, {
          newOwnerUserId: admin.id,
        })
      ).status,
    ).toBe(403);
  });

  it('prevents the owner from leaving without transferring ownership', async () => {
    const res = await owner.client.post(`/organizations/${orgId}/leave`);
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('OWNER_CANNOT_LEAVE');
  });

  it('records role changes in the audit log', async () => {
    const res = await owner.client
      .get(`/organizations/${orgId}/audit-logs?action=member.role_changed`)
      .expect(200);
    expect(res.body.data.length).toBeGreaterThanOrEqual(2);
    expect(res.body.data[0].actor.id).toBe(admin.id);
  });

  it('restricts platform administration to SUPER_ADMIN', async () => {
    expect((await owner.client.get('/admin/stats')).status).toBe(403);
  });
});
