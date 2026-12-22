import type {
  BillingInterval,
  Payment,
  Subscription,
  SubscriptionPlan,
  SubscriptionStatus,
} from '@prisma/client';
import type { PaymentDto, PlanCode, PlanDto, SubscriptionDto } from '@keystone/shared';
import { prisma } from '@/config/prisma';
import { primaryFrontendUrl } from '@/config/env';
import { logger } from '@/config/logger';
import {
  BadRequestError,
  ConflictError,
  NotFoundError,
  ServiceUnavailableError,
} from '@/errors/AppError';
import { buildPaginationMeta } from '@/utils/pagination';
import type { ClientInfo } from '@/utils/request';
import { AuditAction, auditService } from '@/modules/audit/audit.service';
import { notificationService } from '@/modules/notifications/notification.service';
import { getFreePlan, getUsage, isEntitled, planFeatures } from './entitlement.service';
import { paymentRepository, planRepository, subscriptionRepository } from './billing.repository';
import { stripeProvider, type Stripe } from './stripe.provider';

type SubWithPlan = Subscription & { plan: SubscriptionPlan };

function priceIdFor(plan: SubscriptionPlan, interval: BillingInterval): string | null {
  return interval === 'YEAR' ? plan.stripePriceYearlyId : plan.stripePriceMonthlyId;
}

export function toPlanDto(plan: SubscriptionPlan): PlanDto {
  return {
    id: plan.id,
    code: plan.code as PlanCode,
    name: plan.name,
    description: plan.description,
    priceMonthlyCents: plan.priceMonthlyCents,
    priceYearlyCents: plan.priceYearlyCents,
    currency: plan.currency,
    maxMembers: plan.maxMembers,
    maxProjects: plan.maxProjects,
    features: planFeatures(plan),
    trialDays: plan.trialDays,
    checkoutAvailable:
      plan.priceMonthlyCents > 0 &&
      stripeProvider.isConfigured() &&
      Boolean(plan.stripePriceMonthlyId || plan.stripePriceYearlyId),
  };
}

function toPaymentDto(p: Payment): PaymentDto {
  return {
    id: p.id,
    amountCents: p.amountCents,
    currency: p.currency,
    status: p.status,
    description: p.description,
    invoiceUrl: p.invoiceUrl,
    paidAt: p.paidAt?.toISOString() ?? null,
    createdAt: p.createdAt.toISOString(),
  };
}

const STRIPE_STATUS: Record<string, SubscriptionStatus> = {
  trialing: 'TRIALING',
  active: 'ACTIVE',
  past_due: 'PAST_DUE',
  canceled: 'CANCELED',
  unpaid: 'UNPAID',
  incomplete: 'INCOMPLETE',
  incomplete_expired: 'INCOMPLETE',
  paused: 'PAST_DUE',
};

const fromUnix = (v: number | null | undefined) =>
  typeof v === 'number' ? new Date(v * 1000) : null;

async function loadSubscription(organizationId: string): Promise<SubWithPlan> {
  const sub = await subscriptionRepository.findByOrg(prisma, organizationId);
  if (!sub) throw new NotFoundError('Subscription');
  return sub;
}

/** Downgrades must not leave the organization above the target plan's limits. */
async function assertFitsPlan(organizationId: string, target: SubscriptionPlan) {
  const usage = await getUsage(prisma, organizationId, target);
  const over = usage.filter((u) => u.limit !== null && u.used > u.limit);
  if (over.length) {
    const summary = over.map((o) => `${o.used}/${o.limit} ${o.metric}`).join(', ');
    throw new ConflictError(
      `Your current usage exceeds the ${target.name} plan limits (${summary}).`,
      'USAGE_EXCEEDS_PLAN',
      { over },
    );
  }
}

async function revertToFree(
  organizationId: string,
  actorId: string | null,
  reason: string,
  client?: Partial<ClientInfo>,
) {
  const free = await getFreePlan(prisma);
  await prisma.$transaction(async (tx) => {
    await subscriptionRepository.update(tx, organizationId, {
      planId: free.id,
      status: 'ACTIVE',
      billingInterval: 'MONTH',
      trialEndsAt: null,
      cancelAtPeriodEnd: false,
      canceledAt: new Date(),
      stripeSubscriptionId: null,
      currentPeriodStart: new Date(),
      currentPeriodEnd: null,
    });
    await auditService.record(tx, {
      action: AuditAction.SUBSCRIPTION_CANCELED,
      entityType: 'subscription',
      organizationId,
      actorId,
      metadata: { reason, newPlan: 'FREE' },
      client,
    });
  });
}

export const billingService = {
  async listPlans(): Promise<PlanDto[]> {
    return (await planRepository.listActive(prisma)).map(toPlanDto);
  },

  async getSubscription(organizationId: string): Promise<SubscriptionDto> {
    const [sub, org] = await Promise.all([
      loadSubscription(organizationId),
      prisma.organization.findUniqueOrThrow({
        where: { id: organizationId },
        select: { trialUsedAt: true },
      }),
    ]);
    const effective = isEntitled(sub) ? sub.plan : await getFreePlan(prisma);
    return {
      id: sub.id,
      status: sub.status,
      billingInterval: sub.billingInterval,
      plan: toPlanDto(sub.plan),
      effectivePlanCode: effective.code as PlanCode,
      currentPeriodStart: sub.currentPeriodStart?.toISOString() ?? null,
      currentPeriodEnd: sub.currentPeriodEnd?.toISOString() ?? null,
      trialEndsAt: sub.trialEndsAt?.toISOString() ?? null,
      trialAvailable: !org.trialUsedAt && !sub.stripeSubscriptionId,
      cancelAtPeriodEnd: sub.cancelAtPeriodEnd,
      canceledAt: sub.canceledAt?.toISOString() ?? null,
      hasPaymentMethod: Boolean(sub.stripeCustomerId),
      billingProviderConfigured: stripeProvider.isConfigured(),
      usage: await getUsage(prisma, organizationId, effective),
    };
  },

  async listPayments(organizationId: string, page: number, pageSize: number) {
    const [rows, total] = await paymentRepository.list(
      prisma,
      organizationId,
      (page - 1) * pageSize,
      pageSize,
    );
    return { items: rows.map(toPaymentDto), meta: buildPaginationMeta(page, pageSize, total) };
  },

  /** Starts a no-card trial of a paid plan. Each organization can trial once. */
  async startTrial(
    organizationId: string,
    actorId: string,
    planCode: PlanCode,
    client: ClientInfo,
  ) {
    const plan = await planRepository.findByCode(prisma, planCode);
    if (!plan || plan.priceMonthlyCents === 0 || plan.trialDays <= 0) {
      throw new BadRequestError('This plan does not offer a trial', 'TRIAL_NOT_AVAILABLE');
    }
    const sub = await loadSubscription(organizationId);
    if (sub.stripeSubscriptionId) {
      throw new ConflictError('Organization already has a paid subscription', 'ALREADY_SUBSCRIBED');
    }

    const now = new Date();
    const trialEndsAt = new Date(now.getTime() + plan.trialDays * 86_400_000);
    await prisma.$transaction(async (tx) => {
      const claimed = await tx.organization.updateMany({
        where: { id: organizationId, trialUsedAt: null },
        data: { trialUsedAt: now },
      });
      if (claimed.count !== 1) {
        throw new ConflictError('The free trial has already been used', 'TRIAL_USED');
      }
      await subscriptionRepository.update(tx, organizationId, {
        planId: plan.id,
        status: 'TRIALING',
        trialStartedAt: now,
        trialEndsAt,
        currentPeriodStart: now,
        currentPeriodEnd: trialEndsAt,
        cancelAtPeriodEnd: false,
        canceledAt: null,
      });
      await auditService.record(tx, {
        action: AuditAction.SUBSCRIPTION_TRIAL_STARTED,
        entityType: 'subscription',
        entityId: sub.id,
        organizationId,
        actorId,
        metadata: { plan: plan.code, trialEndsAt: trialEndsAt.toISOString() },
        client,
      });
      await notificationService.notifyOrgRoles(tx, organizationId, ['OWNER', 'ADMIN'], {
        category: 'BILLING',
        title: `${plan.name} trial started`,
        body: `Your ${plan.trialDays}-day ${plan.name} trial ends on ${trialEndsAt.toDateString()}.`,
        link: '/app/billing',
      });
    });
    return this.getSubscription(organizationId);
  },

  /** Creates a Stripe Checkout session for a paid plan and returns its URL. */
  async createCheckout(
    organizationId: string,
    actor: { userId: string; email: string },
    planCode: PlanCode,
    interval: BillingInterval,
  ) {
    const plan = await planRepository.findByCode(prisma, planCode);
    if (!plan || plan.priceMonthlyCents === 0)
      throw new BadRequestError('Choose a paid plan for checkout');
    const priceId = priceIdFor(plan, interval);
    if (!stripeProvider.isConfigured() || !priceId) {
      throw new ServiceUnavailableError(
        'Online checkout is not configured for this plan',
        'BILLING_NOT_CONFIGURED',
      );
    }
    const sub = await loadSubscription(organizationId);
    if (sub.stripeSubscriptionId && isEntitled(sub)) {
      throw new ConflictError('Use plan change for an existing subscription', 'ALREADY_SUBSCRIBED');
    }
    await assertFitsPlan(organizationId, plan);
    const stripe = stripeProvider.client();

    let customerId = sub.stripeCustomerId;
    if (!customerId) {
      const org = await prisma.organization.findUniqueOrThrow({ where: { id: organizationId } });
      const customer = await stripe.customers.create(
        { name: org.name, email: actor.email, metadata: { organizationId } },
        { idempotencyKey: `customer-${organizationId}` },
      );
      customerId = customer.id;
      await subscriptionRepository.update(prisma, organizationId, { stripeCustomerId: customerId });
    }
    const session = await stripe.checkout.sessions.create({
      mode: 'subscription',
      customer: customerId,
      client_reference_id: organizationId,
      line_items: [{ price: priceId, quantity: 1 }],
      success_url: `${primaryFrontendUrl}/app/billing?checkout=success`,
      cancel_url: `${primaryFrontendUrl}/app/billing?checkout=canceled`,
      metadata: { organizationId, planCode, initiatedBy: actor.userId },
      subscription_data: { metadata: { organizationId, planCode } },
      allow_promotion_codes: true,
    });
    if (!session.url)
      throw new ServiceUnavailableError('Could not start checkout', 'CHECKOUT_FAILED');
    return { url: session.url };
  },

  /** Upgrades/downgrades. Paid→paid goes through Stripe; →FREE cancels at period end. */
  async changePlan(
    organizationId: string,
    actorId: string,
    planCode: PlanCode,
    interval: BillingInterval,
    client: ClientInfo,
  ) {
    const [target, sub] = await Promise.all([
      planRepository.findByCode(prisma, planCode),
      loadSubscription(organizationId),
    ]);
    if (!target) throw new NotFoundError('Plan');
    if (
      target.id === sub.plan.id &&
      sub.billingInterval === interval &&
      isEntitled(sub) &&
      !sub.cancelAtPeriodEnd
    ) {
      throw new BadRequestError('You are already on this plan', 'SAME_PLAN');
    }
    await assertFitsPlan(organizationId, target);

    if (target.code === 'FREE') {
      if (sub.stripeSubscriptionId) {
        const updated = await stripeProvider
          .client()
          .subscriptions.update(sub.stripeSubscriptionId, { cancel_at_period_end: true });
        await this.syncStripeSubscription(updated);
      } else {
        await revertToFree(organizationId, actorId, 'downgrade_to_free', client);
      }
      return this.getSubscription(organizationId);
    }

    if (!sub.stripeSubscriptionId || !isEntitled(sub)) {
      throw new ConflictError('Complete checkout to subscribe to a paid plan', 'CHECKOUT_REQUIRED');
    }
    const priceId = priceIdFor(target, interval);
    if (!priceId) {
      throw new ServiceUnavailableError(
        'This plan is not available for online billing',
        'BILLING_NOT_CONFIGURED',
      );
    }
    const stripe = stripeProvider.client();
    const current = await stripe.subscriptions.retrieve(sub.stripeSubscriptionId);
    const itemId = current.items.data[0]?.id;
    if (!itemId)
      throw new ServiceUnavailableError(
        'Subscription has no billable item',
        'BILLING_STATE_INVALID',
      );
    const updated = await stripe.subscriptions.update(sub.stripeSubscriptionId, {
      items: [{ id: itemId, price: priceId }],
      proration_behavior: 'create_prorations',
      cancel_at_period_end: false,
      metadata: { organizationId, planCode },
    });
    await this.syncStripeSubscription(updated);
    await auditService.recordSafe({
      action: AuditAction.SUBSCRIPTION_CHANGED,
      entityType: 'subscription',
      entityId: sub.id,
      organizationId,
      actorId,
      metadata: { from: sub.plan.code, to: target.code, interval },
      client,
    });
    return this.getSubscription(organizationId);
  },

  async cancel(organizationId: string, actorId: string, client: ClientInfo) {
    const sub = await loadSubscription(organizationId);
    if (sub.plan.code === 'FREE' && !sub.stripeSubscriptionId) {
      throw new BadRequestError('There is no paid subscription to cancel', 'NOTHING_TO_CANCEL');
    }
    if (sub.stripeSubscriptionId) {
      const updated = await stripeProvider
        .client()
        .subscriptions.update(sub.stripeSubscriptionId, { cancel_at_period_end: true });
      await this.syncStripeSubscription(updated);
      await auditService.recordSafe({
        action: AuditAction.SUBSCRIPTION_CANCELED,
        entityType: 'subscription',
        entityId: sub.id,
        organizationId,
        actorId,
        metadata: { atPeriodEnd: true },
        client,
      });
    } else {
      await revertToFree(organizationId, actorId, 'trial_canceled', client);
    }
    return this.getSubscription(organizationId);
  },

  async resume(organizationId: string, actorId: string, client: ClientInfo) {
    const sub = await loadSubscription(organizationId);
    if (!sub.stripeSubscriptionId || !sub.cancelAtPeriodEnd) {
      throw new BadRequestError('There is no scheduled cancellation to undo', 'NOTHING_TO_RESUME');
    }
    const updated = await stripeProvider
      .client()
      .subscriptions.update(sub.stripeSubscriptionId, { cancel_at_period_end: false });
    await this.syncStripeSubscription(updated);
    await auditService.recordSafe({
      action: AuditAction.SUBSCRIPTION_RESUMED,
      entityType: 'subscription',
      entityId: sub.id,
      organizationId,
      actorId,
      client,
    });
    return this.getSubscription(organizationId);
  },

  async createPortalSession(organizationId: string) {
    const sub = await loadSubscription(organizationId);
    if (!sub.stripeCustomerId)
      throw new BadRequestError('No billing account exists yet', 'NO_BILLING_ACCOUNT');
    const session = await stripeProvider.client().billingPortal.sessions.create({
      customer: sub.stripeCustomerId,
      return_url: `${primaryFrontendUrl}/app/billing`,
    });
    return { url: session.url };
  },

  /** Mirrors a Stripe subscription into the local record. Stripe is the source of truth for paid plans. */
  async syncStripeSubscription(stripeSub: Stripe.Subscription) {
    const customerId =
      typeof stripeSub.customer === 'string' ? stripeSub.customer : stripeSub.customer.id;
    let local =
      (await subscriptionRepository.findByStripeSubscriptionId(prisma, stripeSub.id)) ??
      (await subscriptionRepository.findByStripeCustomerId(prisma, customerId));
    const metaOrg = stripeSub.metadata?.organizationId;
    if (!local && metaOrg) local = await subscriptionRepository.findByOrg(prisma, metaOrg);
    if (!local) {
      logger.warn(
        { stripeSubscriptionId: stripeSub.id },
        'Stripe subscription does not match any organization',
      );
      return;
    }
    const target = local;

    const status = STRIPE_STATUS[stripeSub.status] ?? 'INCOMPLETE';
    if (status === 'CANCELED') {
      await revertToFree(target.organizationId, null, 'stripe_subscription_ended');
      await notificationService.notifyOrgRoles(prisma, target.organizationId, ['OWNER', 'ADMIN'], {
        category: 'BILLING',
        title: 'Subscription ended',
        body: 'Your paid subscription has ended and the organization is now on the Free plan.',
        link: '/app/billing',
      });
      return;
    }

    const item = stripeSub.items.data[0];
    const priceId = item?.price.id;
    const plan = priceId ? await planRepository.findByStripePrice(prisma, priceId) : null;
    if (!plan)
      logger.warn({ priceId }, 'Stripe price is not mapped to a plan; keeping current plan');
    const interval: BillingInterval = item?.price.recurring?.interval === 'year' ? 'YEAR' : 'MONTH';
    // Stripe API 2025+ exposes billing periods on subscription items; older versions on the subscription.
    type Period = { current_period_start?: number; current_period_end?: number };
    const itemPeriod = item as unknown as Period | undefined;
    const subPeriod = stripeSub as unknown as Period;

    const previousPlan = target.plan.code;
    await prisma.$transaction(async (tx) => {
      await subscriptionRepository.update(tx, target.organizationId, {
        ...(plan ? { planId: plan.id } : {}),
        status,
        billingInterval: interval,
        stripeSubscriptionId: stripeSub.id,
        stripeCustomerId: customerId,
        cancelAtPeriodEnd: stripeSub.cancel_at_period_end,
        canceledAt: fromUnix(stripeSub.canceled_at),
        trialEndsAt: fromUnix(stripeSub.trial_end),
        currentPeriodStart: fromUnix(
          itemPeriod?.current_period_start ?? subPeriod.current_period_start,
        ),
        currentPeriodEnd: fromUnix(itemPeriod?.current_period_end ?? subPeriod.current_period_end),
      });
      if (plan && plan.code !== previousPlan) {
        await auditService.record(tx, {
          action: AuditAction.SUBSCRIPTION_CHANGED,
          entityType: 'subscription',
          entityId: target.id,
          organizationId: target.organizationId,
          metadata: { from: previousPlan, to: plan.code, source: 'stripe' },
        });
        await notificationService.notifyOrgRoles(tx, target.organizationId, ['OWNER', 'ADMIN'], {
          category: 'BILLING',
          title: 'Plan updated',
          body: `Your organization is now on the ${plan.name} plan.`,
          link: '/app/billing',
        });
      }
    });
  },

  /** Records an invoice outcome as a Payment row (idempotent by invoice id). */
  async recordInvoice(invoice: Stripe.Invoice, outcome: 'SUCCEEDED' | 'FAILED') {
    const customerId =
      typeof invoice.customer === 'string' ? invoice.customer : invoice.customer?.id;
    const invoiceId = invoice.id;
    if (!customerId || !invoiceId) return;
    const sub = await subscriptionRepository.findByStripeCustomerId(prisma, customerId);
    if (!sub) {
      logger.warn({ invoiceId }, 'Invoice customer does not match any organization');
      return;
    }
    const amount = outcome === 'SUCCEEDED' ? invoice.amount_paid : invoice.amount_due;
    await prisma.$transaction(async (tx) => {
      await paymentRepository.upsertByInvoice(tx, invoiceId, {
        organizationId: sub.organizationId,
        subscriptionId: sub.id,
        amountCents: amount,
        currency: invoice.currency,
        status: outcome,
        description:
          invoice.lines?.data[0]?.description?.slice(0, 255) ??
          `Invoice ${invoice.number ?? invoiceId}`,
        invoiceUrl: invoice.hosted_invoice_url ?? null,
        paidAt:
          outcome === 'SUCCEEDED'
            ? (fromUnix(invoice.status_transitions?.paid_at) ?? new Date())
            : null,
        stripePaymentIntentId: null,
      });
      await auditService.record(tx, {
        action:
          outcome === 'SUCCEEDED' ? AuditAction.PAYMENT_SUCCEEDED : AuditAction.PAYMENT_FAILED,
        entityType: 'payment',
        entityId: invoiceId,
        organizationId: sub.organizationId,
        metadata: { amountCents: amount, currency: invoice.currency },
      });
      if (outcome === 'FAILED') {
        await notificationService.notifyOrgRoles(tx, sub.organizationId, ['OWNER', 'ADMIN'], {
          category: 'BILLING',
          title: 'Payment failed',
          body: 'We could not process your latest payment. Please update your payment method.',
          link: '/app/billing',
        });
      }
    });
  },

  /** Marks expired local (no-card) trials as ended and reverts them to the FREE plan. */
  async expireTrials(now = new Date()): Promise<number> {
    const expired = await prisma.subscription.findMany({
      where: { status: 'TRIALING', stripeSubscriptionId: null, trialEndsAt: { lte: now } },
      select: { organizationId: true },
      take: 500,
    });
    for (const { organizationId } of expired) {
      await revertToFree(organizationId, null, 'trial_expired');
      await auditService.recordSafe({
        action: AuditAction.SUBSCRIPTION_TRIAL_ENDED,
        entityType: 'subscription',
        organizationId,
      });
      await notificationService.notifyOrgRoles(prisma, organizationId, ['OWNER', 'ADMIN'], {
        category: 'BILLING',
        title: 'Trial ended',
        body: 'Your trial has ended and the organization is back on the Free plan. Upgrade any time to keep premium features.',
        link: '/app/billing',
      });
    }
    return expired.length;
  },
};
