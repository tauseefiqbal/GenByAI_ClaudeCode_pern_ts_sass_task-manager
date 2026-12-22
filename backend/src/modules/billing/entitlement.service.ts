import type { Subscription, SubscriptionPlan } from '@prisma/client';
import type { FeatureKey, PlanCode, UsageItemDto, UsageMetric } from '@keystone/shared';
import { FEATURES } from '@keystone/shared';
import type { RequestHandler } from 'express';
import { prisma, type DbClient } from '@/config/prisma';
import { PaymentRequiredError, ServiceUnavailableError } from '@/errors/AppError';
import { requireTenant } from '@/utils/request';
import { planRepository } from './billing.repository';

const ENTITLED_STATUSES = new Set(['ACTIVE', 'TRIALING', 'PAST_DUE']);

type SubscriptionWithPlan = Subscription & { plan: SubscriptionPlan };

/**
 * Returns the plan an organization is actually entitled to right now. A canceled, unpaid,
 * incomplete or locally-expired trial subscription falls back to the FREE plan.
 */
export function isEntitled(
  sub: SubscriptionWithPlan | null,
  now = new Date(),
): sub is SubscriptionWithPlan {
  if (!sub || !ENTITLED_STATUSES.has(sub.status)) return false;
  if (
    sub.status === 'TRIALING' &&
    !sub.stripeSubscriptionId &&
    sub.trialEndsAt &&
    sub.trialEndsAt <= now
  ) {
    return false;
  }
  return true;
}

export async function getFreePlan(db: DbClient): Promise<SubscriptionPlan> {
  const plan = await planRepository.findByCode(db, 'FREE');
  if (!plan)
    throw new ServiceUnavailableError('Subscription plans are not configured', 'PLANS_MISSING');
  return plan;
}

export async function getEffectivePlan(db: DbClient, organizationId: string) {
  const sub = await db.subscription.findUnique({
    where: { organizationId },
    include: { plan: true },
  });
  const plan = isEntitled(sub) ? sub.plan : await getFreePlan(db);
  return { plan, subscription: sub };
}

export function planFeatures(plan: SubscriptionPlan): FeatureKey[] {
  return plan.features.filter((f): f is FeatureKey => f in FEATURES);
}

export async function getUsage(
  db: DbClient,
  organizationId: string,
  plan: SubscriptionPlan,
): Promise<UsageItemDto[]> {
  const [members, pendingInvites, projects] = await Promise.all([
    db.organizationMember.count({ where: { organizationId } }),
    db.invitation.count({
      where: { organizationId, status: 'PENDING', expiresAt: { gt: new Date() } },
    }),
    db.project.count({ where: { organizationId, deletedAt: null } }),
  ]);
  return [
    { metric: 'members', used: members + pendingInvites, limit: plan.maxMembers },
    { metric: 'projects', used: projects, limit: plan.maxProjects },
  ];
}

const METRIC_LABEL: Record<UsageMetric, string> = { members: 'members', projects: 'projects' };

/** Throws 402 when adding `increment` units would exceed the organization's plan limit. */
export async function assertWithinLimit(
  db: DbClient,
  organizationId: string,
  metric: UsageMetric,
  increment = 1,
): Promise<void> {
  const { plan } = await getEffectivePlan(db, organizationId);
  const usage = (await getUsage(db, organizationId, plan)).find((u) => u.metric === metric)!;
  if (usage.limit !== null && usage.used + increment > usage.limit) {
    throw new PaymentRequiredError(
      `Your ${plan.name} plan allows up to ${usage.limit} ${METRIC_LABEL[metric]}. Upgrade to add more.`,
      'PLAN_LIMIT_REACHED',
      { metric, limit: usage.limit, used: usage.used, planCode: plan.code as PlanCode },
    );
  }
}

export async function hasFeature(
  db: DbClient,
  organizationId: string,
  feature: FeatureKey,
): Promise<boolean> {
  const { plan } = await getEffectivePlan(db, organizationId);
  return plan.features.includes(feature);
}

/** Route guard for plan-gated features. */
export function requireFeature(feature: FeatureKey): RequestHandler {
  return async (req, _res, next) => {
    const tenant = requireTenant(req);
    if (!(await hasFeature(prisma, tenant.organizationId, feature))) {
      throw new PaymentRequiredError(
        `${FEATURES[feature]} is not available on your current plan. Upgrade to unlock it.`,
        'FEATURE_NOT_AVAILABLE',
        { feature },
      );
    }
    next();
  };
}
