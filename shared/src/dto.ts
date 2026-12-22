import type { OrgRole, PlatformRole } from './roles';
import type { Permission } from './permissions';
import type { BillingInterval, FeatureKey, PlanCode, SubscriptionStatus } from './plans';

export type ISODateString = string;

export interface UserDto {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  fullName: string;
  avatarUrl: string | null;
  jobTitle: string | null;
  platformRole: PlatformRole;
  status: 'ACTIVE' | 'DEACTIVATED';
  emailVerified: boolean;
  lastLoginAt: ISODateString | null;
  createdAt: ISODateString;
}

export interface UserPreferencesDto {
  theme: 'LIGHT' | 'DARK' | 'SYSTEM';
  locale: string;
  timezone: string;
  emailNotifications: boolean;
  productUpdates: boolean;
  defaultOrganizationId: string | null;
}

export interface MembershipSummaryDto {
  organizationId: string;
  organizationName: string;
  organizationSlug: string;
  role: OrgRole;
  planCode: PlanCode;
}

export interface MeDto {
  user: UserDto;
  preferences: UserPreferencesDto;
  memberships: MembershipSummaryDto[];
}

export interface OrganizationDto {
  id: string;
  name: string;
  slug: string;
  logoUrl: string | null;
  ownerId: string;
  createdAt: ISODateString;
  updatedAt: ISODateString;
}

export interface CurrentMembershipDto {
  organization: OrganizationDto;
  role: OrgRole;
  roleLevel: number;
  permissions: Permission[];
  features: FeatureKey[];
  planCode: PlanCode;
}

export interface MemberDto {
  id: string;
  userId: string;
  email: string;
  firstName: string;
  lastName: string;
  fullName: string;
  avatarUrl: string | null;
  role: OrgRole;
  joinedAt: ISODateString;
  isOwner: boolean;
}

export type InvitationStatus = 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'REVOKED' | 'EXPIRED';

export interface InvitationDto {
  id: string;
  email: string;
  role: OrgRole;
  status: InvitationStatus;
  expiresAt: ISODateString;
  createdAt: ISODateString;
  invitedBy: { id: string; fullName: string } | null;
  organization: { id: string; name: string; slug: string };
}

export type ProjectStatus = 'PLANNING' | 'ACTIVE' | 'ON_HOLD' | 'COMPLETED' | 'ARCHIVED';
export type ProjectPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';

export interface ProjectDto {
  id: string;
  organizationId: string;
  name: string;
  description: string | null;
  status: ProjectStatus;
  priority: ProjectPriority;
  startDate: string | null;
  dueDate: string | null;
  budgetCents: number | null;
  createdBy: { id: string; fullName: string } | null;
  createdAt: ISODateString;
  updatedAt: ISODateString;
}

export interface PlanDto {
  id: string;
  code: PlanCode;
  name: string;
  description: string;
  priceMonthlyCents: number;
  priceYearlyCents: number;
  currency: string;
  maxMembers: number | null;
  maxProjects: number | null;
  features: FeatureKey[];
  trialDays: number;
  checkoutAvailable: boolean;
}

export interface UsageItemDto {
  metric: 'members' | 'projects';
  used: number;
  limit: number | null;
}

export interface SubscriptionDto {
  id: string;
  status: SubscriptionStatus;
  billingInterval: BillingInterval;
  plan: PlanDto;
  effectivePlanCode: PlanCode;
  currentPeriodStart: ISODateString | null;
  currentPeriodEnd: ISODateString | null;
  trialEndsAt: ISODateString | null;
  trialAvailable: boolean;
  cancelAtPeriodEnd: boolean;
  canceledAt: ISODateString | null;
  hasPaymentMethod: boolean;
  billingProviderConfigured: boolean;
  usage: UsageItemDto[];
}

export interface PaymentDto {
  id: string;
  amountCents: number;
  currency: string;
  status: 'PENDING' | 'SUCCEEDED' | 'FAILED' | 'REFUNDED';
  description: string | null;
  invoiceUrl: string | null;
  paidAt: ISODateString | null;
  createdAt: ISODateString;
}

export type NotificationCategory =
  'SYSTEM' | 'ORGANIZATION' | 'INVITATION' | 'BILLING' | 'SECURITY' | 'PROJECT';

export interface NotificationDto {
  id: string;
  category: NotificationCategory;
  title: string;
  body: string;
  link: string | null;
  organizationId: string | null;
  readAt: ISODateString | null;
  createdAt: ISODateString;
}

export interface AuditLogDto {
  id: string;
  action: string;
  entityType: string;
  entityId: string | null;
  metadata: Record<string, unknown> | null;
  ipAddress: string | null;
  createdAt: ISODateString;
  actor: { id: string; fullName: string; email: string } | null;
}

export interface SessionDto {
  id: string;
  userAgent: string | null;
  ipAddress: string | null;
  createdAt: ISODateString;
  lastUsedAt: ISODateString;
  expiresAt: ISODateString;
  current: boolean;
}

export interface RoleDto {
  id: string;
  key: OrgRole;
  name: string;
  description: string;
  level: number;
  permissions: Permission[];
}

export interface DashboardDto {
  counts: {
    members: number;
    projects: number;
    activeProjects: number;
    pendingInvitations: number;
  };
  projectsByStatus: Record<ProjectStatus, number>;
  usage: UsageItemDto[];
  planCode: PlanCode;
  subscriptionStatus: SubscriptionStatus;
  recentProjects: ProjectDto[];
  recentActivity: AuditLogDto[];
}
