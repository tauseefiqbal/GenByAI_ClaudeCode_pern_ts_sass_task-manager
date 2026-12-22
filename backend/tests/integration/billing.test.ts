import { beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import Stripe from 'stripe';
import { API, app, createOrg, prisma, registerUser, type RegisteredUser } from '../helpers/api';
import { TEST_WEBHOOK_SECRET } from '../helpers/test-env';

function signedWebhook(payload: object) {
  const body = JSON.stringify(payload);
  const header = Stripe.webhooks.generateTestHeaderString({
    payload: body,
    secret: TEST_WEBHOOK_SECRET,
  });
  return request(app)
    .post(`${API}/billing/webhook`)
    .set('stripe-signature', header)
    .set('content-type', 'application/json')
    .send(body);
}

describe('Plans, entitlements and billing', () => {
  let owner: RegisteredUser;
  let orgId: string;

  beforeAll(async () => {
    owner = await registerUser({ verify: true });
    orgId = (await createOrg(owner, 'Billing Co')).id;
  });

  it('publishes the plan catalogue publicly', async () => {
    const res = await request(app).get(`${API}/plans`).expect(200);
    expect(res.body.data.map((p: { code: string }) => p.code)).toEqual([
      'FREE',
      'STARTER',
      'PROFESSIONAL',
      'ENTERPRISE',
    ]);
    expect(res.headers['cache-control']).toContain('max-age=300');
  });

  it('starts organizations on the Free plan with usage tracking', async () => {
    const res = await owner.client.get(`/organizations/${orgId}/billing/subscription`).expect(200);
    expect(res.body.data.plan.code).toBe('FREE');
    expect(res.body.data.status).toBe('ACTIVE');
    expect(res.body.data.trialAvailable).toBe(true);
    expect(res.body.data.usage).toEqual([
      { metric: 'members', used: 1, limit: 3 },
      { metric: 'projects', used: 0, limit: 3 },
    ]);
  });

  it('enforces plan limits on projects', async () => {
    for (const n of [1, 2, 3])
      await owner.client
        .post(`/organizations/${orgId}/projects`, { name: `Project ${n}` })
        .expect(201);
    const fourth = await owner.client.post(`/organizations/${orgId}/projects`, {
      name: 'Project 4',
    });
    expect(fourth.status).toBe(402);
    expect(fourth.body.details).toMatchObject({ metric: 'projects', limit: 3, used: 3 });
  });

  it('gates premium features by plan', async () => {
    expect((await owner.client.get(`/organizations/${orgId}/audit-logs`)).status).toBe(402);
    expect((await owner.client.get(`/organizations/${orgId}/projects/export`)).status).toBe(402);
  });

  it('refuses paid checkout when no billing provider price is configured', async () => {
    const res = await owner.client.post(`/organizations/${orgId}/billing/checkout`, {
      planCode: 'ENTERPRISE',
      interval: 'MONTH',
    });
    expect(res.status).toBe(503);
    expect(res.body.code).toBe('BILLING_NOT_CONFIGURED');
  });

  it('lets an owner with an unverified email reach checkout', async () => {
    const unverified = await registerUser();
    const unverifiedOrgId = (await createOrg(unverified, 'Unverified Co')).id;
    const res = await unverified.client.post(`/organizations/${unverifiedOrgId}/billing/checkout`, {
      planCode: 'ENTERPRISE',
      interval: 'MONTH',
    });
    // Passes the auth/permission layer and fails only on the (deliberately) missing price.
    expect(res.body.code).not.toBe('EMAIL_NOT_VERIFIED');
    expect(res.status).toBe(503);
    expect(res.body.code).toBe('BILLING_NOT_CONFIGURED');
  });

  it('starts a one-time trial that unlocks features and limits', async () => {
    const res = await owner.client
      .post(`/organizations/${orgId}/billing/trial`, { planCode: 'PROFESSIONAL' })
      .expect(200);
    expect(res.body.data.status).toBe('TRIALING');
    expect(res.body.data.effectivePlanCode).toBe('PROFESSIONAL');
    await owner.client.post(`/organizations/${orgId}/projects`, { name: 'Project 4' }).expect(201);
    await owner.client.get(`/organizations/${orgId}/audit-logs`).expect(200);

    const csv = await owner.client.get(`/organizations/${orgId}/projects/export`).expect(200);
    expect(csv.headers['content-type']).toContain('text/csv');
    expect(csv.text.split('\r\n')[0]).toContain('id,name,status');

    expect(
      (await owner.client.post(`/organizations/${orgId}/billing/trial`, { planCode: 'STARTER' }))
        .status,
    ).toBe(409);
  });

  it('blocks downgrades that would exceed the target plan limits', async () => {
    const res = await owner.client.post(`/organizations/${orgId}/billing/change-plan`, {
      planCode: 'FREE',
      interval: 'MONTH',
    });
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('USAGE_EXCEEDS_PLAN');
  });

  it('requires checkout to move a trial onto a paid plan', async () => {
    const res = await owner.client.post(`/organizations/${orgId}/billing/change-plan`, {
      planCode: 'STARTER',
      interval: 'MONTH',
    });
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('CHECKOUT_REQUIRED');
  });

  it('expires lapsed trials back to Free', async () => {
    const other = await registerUser({ verify: true });
    const org = await createOrg(other);
    await other.client
      .post(`/organizations/${org.id}/billing/trial`, { planCode: 'STARTER' })
      .expect(200);
    await prisma.subscription.update({
      where: { organizationId: org.id },
      data: { trialEndsAt: new Date(Date.now() - 1000) },
    });
    // Entitlements fall back immediately, even before the background job runs.
    const before = await other.client
      .get(`/organizations/${org.id}/billing/subscription`)
      .expect(200);
    expect(before.body.data.effectivePlanCode).toBe('FREE');
    const { billingService } = await import('@/modules/billing/billing.service');
    expect(await billingService.expireTrials()).toBeGreaterThanOrEqual(1);
    const after = await other.client
      .get(`/organizations/${org.id}/billing/subscription`)
      .expect(200);
    expect(after.body.data.plan.code).toBe('FREE');
    expect(after.body.data.status).toBe('ACTIVE');
  });

  describe('Stripe webhooks', () => {
    beforeAll(async () => {
      await prisma.subscription.update({
        where: { organizationId: orgId },
        data: { stripeCustomerId: 'cus_test_billing_co' },
      });
    });

    it('rejects unsigned or tampered payloads', async () => {
      const unsigned = await request(app)
        .post(`${API}/billing/webhook`)
        .set('content-type', 'application/json')
        .send('{}');
      expect(unsigned.status).toBe(400);
      const bad = await request(app)
        .post(`${API}/billing/webhook`)
        .set('stripe-signature', 't=1,v1=deadbeef')
        .set('content-type', 'application/json')
        .send('{"id":"evt_x"}');
      expect(bad.status).toBe(400);
      expect(bad.body.code).toBe('WEBHOOK_SIGNATURE_INVALID');
    });

    it('records paid invoices exactly once (idempotent delivery)', async () => {
      const event = {
        id: 'evt_test_invoice_paid_1',
        object: 'event',
        type: 'invoice.paid',
        data: {
          object: {
            id: 'in_test_1',
            object: 'invoice',
            customer: 'cus_test_billing_co',
            amount_paid: 4900,
            amount_due: 4900,
            currency: 'usd',
            number: 'KS-0001',
            hosted_invoice_url: 'https://invoice.stripe.com/i/test',
            status_transitions: { paid_at: Math.floor(Date.now() / 1000) },
            lines: { data: [{ description: 'Professional plan' }] },
          },
        },
      };
      const first = await signedWebhook(event).expect(200);
      expect(first.body.duplicate).toBe(false);
      const second = await signedWebhook(event).expect(200);
      expect(second.body.duplicate).toBe(true);

      const payments = await owner.client
        .get(`/organizations/${orgId}/billing/payments`)
        .expect(200);
      expect(payments.body.data).toHaveLength(1);
      expect(payments.body.data[0]).toMatchObject({
        amountCents: 4900,
        status: 'SUCCEEDED',
        currency: 'usd',
      });
    });

    it('syncs subscription state from Stripe and notifies on plan changes', async () => {
      const now = Math.floor(Date.now() / 1000);
      await signedWebhook({
        id: 'evt_test_sub_updated_1',
        object: 'event',
        type: 'customer.subscription.updated',
        data: {
          object: {
            id: 'sub_test_1',
            object: 'subscription',
            customer: 'cus_test_billing_co',
            status: 'active',
            cancel_at_period_end: false,
            canceled_at: null,
            trial_end: null,
            metadata: { organizationId: orgId },
            items: {
              data: [
                {
                  id: 'si_1',
                  current_period_start: now,
                  current_period_end: now + 2_592_000,
                  price: { id: 'price_test_pro_month', recurring: { interval: 'month' } },
                },
              ],
            },
          },
        },
      }).expect(200);
      const sub = await owner.client
        .get(`/organizations/${orgId}/billing/subscription`)
        .expect(200);
      expect(sub.body.data).toMatchObject({
        status: 'ACTIVE',
        effectivePlanCode: 'PROFESSIONAL',
        hasPaymentMethod: true,
      });
      expect(sub.body.data.currentPeriodEnd).not.toBeNull();
    });
  });
});
