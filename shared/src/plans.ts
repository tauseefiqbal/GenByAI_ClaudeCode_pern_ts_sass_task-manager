export const PLAN_CODES = ['FREE', 'STARTER', 'PROFESSIONAL', 'ENTERPRISE'] as const;
export type PlanCode = (typeof PLAN_CODES)[number];

/** Feature flags enforced by the backend entitlement service. */
export const FEATURES = {
  audit_log: 'Audit log',
  data_export: 'CSV data export',
} as const;
export type FeatureKey = keyof typeof FEATURES;

export const SUBSCRIPTION_STATUSES = [
  'TRIALING',
  'ACTIVE',
  'PAST_DUE',
  'CANCELED',
  'INCOMPLETE',
  'UNPAID',
] as const;
export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number];

export const BILLING_INTERVALS = ['MONTH', 'YEAR'] as const;
export type BillingInterval = (typeof BILLING_INTERVALS)[number];

/** Usage metrics that have plan limits. */
export const USAGE_METRICS = ['members', 'projects'] as const;
export type UsageMetric = (typeof USAGE_METRICS)[number];
