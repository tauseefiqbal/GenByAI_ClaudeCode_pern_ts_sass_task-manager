import type { FeatureKey, PlanCode } from '@keystone/shared';
import { env } from './env';

export interface PlanDefinition {
  code: PlanCode;
  name: string;
  description: string;
  priceMonthlyCents: number;
  priceYearlyCents: number;
  maxMembers: number | null;
  maxProjects: number | null;
  features: FeatureKey[];
  trialDays: number;
  sortOrder: number;
  stripePriceMonthlyId?: string;
  stripePriceYearlyId?: string;
}

/** Catalogue of plans. Synced to `subscription_plans` at startup; Stripe price IDs come from env. */
export const PLAN_DEFINITIONS: PlanDefinition[] = [
  {
    code: 'FREE',
    name: 'Free',
    description: 'For individuals and small teams getting started.',
    priceMonthlyCents: 0,
    priceYearlyCents: 0,
    maxMembers: 3,
    maxProjects: 3,
    features: [],
    trialDays: 0,
    sortOrder: 0,
  },
  {
    code: 'STARTER',
    name: 'Starter',
    description: 'For growing teams that need more room and accountability.',
    priceMonthlyCents: 1900,
    priceYearlyCents: 19000,
    maxMembers: 10,
    maxProjects: 25,
    features: ['audit_log'],
    trialDays: 14,
    sortOrder: 1,
    stripePriceMonthlyId: env.STRIPE_PRICE_STARTER_MONTHLY,
    stripePriceYearlyId: env.STRIPE_PRICE_STARTER_YEARLY,
  },
  {
    code: 'PROFESSIONAL',
    name: 'Professional',
    description: 'For established teams running many projects.',
    priceMonthlyCents: 4900,
    priceYearlyCents: 49000,
    maxMembers: 50,
    maxProjects: null,
    features: ['audit_log', 'data_export'],
    trialDays: 14,
    sortOrder: 2,
    stripePriceMonthlyId: env.STRIPE_PRICE_PROFESSIONAL_MONTHLY,
    stripePriceYearlyId: env.STRIPE_PRICE_PROFESSIONAL_YEARLY,
  },
  {
    code: 'ENTERPRISE',
    name: 'Enterprise',
    description: 'Unlimited scale for large organizations.',
    priceMonthlyCents: 19900,
    priceYearlyCents: 199000,
    maxMembers: null,
    maxProjects: null,
    features: ['audit_log', 'data_export'],
    trialDays: 14,
    sortOrder: 3,
    stripePriceMonthlyId: env.STRIPE_PRICE_ENTERPRISE_MONTHLY,
    stripePriceYearlyId: env.STRIPE_PRICE_ENTERPRISE_YEARLY,
  },
];
