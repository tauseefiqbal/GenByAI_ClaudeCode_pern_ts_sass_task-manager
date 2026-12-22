import type { Prisma } from '@prisma/client';
import { prisma, type DbClient } from '@/config/prisma';
import { logger } from '@/config/logger';
import type { ClientInfo } from '@/utils/request';

/** Canonical audit actions. Keep in sync with docs/API.md. */
export const AuditAction = {
  USER_REGISTERED: 'user.registered',
  USER_LOGIN: 'user.login',
  USER_LOGIN_FAILED: 'user.login_failed',
  USER_LOGOUT: 'user.logout',
  USER_EMAIL_VERIFIED: 'user.email_verified',
  USER_PASSWORD_RESET_REQUESTED: 'user.password_reset_requested',
  USER_PASSWORD_RESET: 'user.password_reset',
  USER_PASSWORD_CHANGED: 'user.password_changed',
  USER_PROFILE_UPDATED: 'user.profile_updated',
  USER_DEACTIVATED: 'user.deactivated',
  USER_REACTIVATED: 'user.reactivated',
  SESSION_REVOKED: 'session.revoked',
  SESSION_REUSE_DETECTED: 'session.refresh_reuse_detected',
  ORG_CREATED: 'organization.created',
  ORG_UPDATED: 'organization.updated',
  ORG_DELETED: 'organization.deleted',
  ORG_OWNERSHIP_TRANSFERRED: 'organization.ownership_transferred',
  MEMBER_INVITED: 'member.invited',
  MEMBER_INVITATION_REVOKED: 'member.invitation_revoked',
  MEMBER_INVITATION_RESENT: 'member.invitation_resent',
  MEMBER_JOINED: 'member.joined',
  MEMBER_INVITATION_REJECTED: 'member.invitation_rejected',
  MEMBER_ROLE_CHANGED: 'member.role_changed',
  MEMBER_REMOVED: 'member.removed',
  MEMBER_LEFT: 'member.left',
  ROLE_PERMISSIONS_CHANGED: 'role.permissions_changed',
  SUBSCRIPTION_TRIAL_STARTED: 'subscription.trial_started',
  SUBSCRIPTION_CHANGED: 'subscription.changed',
  SUBSCRIPTION_CANCELED: 'subscription.canceled',
  SUBSCRIPTION_RESUMED: 'subscription.resumed',
  SUBSCRIPTION_TRIAL_ENDED: 'subscription.trial_ended',
  PAYMENT_SUCCEEDED: 'payment.succeeded',
  PAYMENT_FAILED: 'payment.failed',
  PROJECT_CREATED: 'project.created',
  PROJECT_UPDATED: 'project.updated',
  PROJECT_DELETED: 'project.deleted',
  PROJECT_EXPORTED: 'project.exported',
} as const;
export type AuditActionValue = (typeof AuditAction)[keyof typeof AuditAction];

export interface AuditEntry {
  action: AuditActionValue;
  entityType: string;
  entityId?: string | null;
  organizationId?: string | null;
  actorId?: string | null;
  metadata?: Prisma.InputJsonValue;
  client?: Partial<ClientInfo>;
}

function toData(entry: AuditEntry): Prisma.AuditLogUncheckedCreateInput {
  return {
    action: entry.action,
    entityType: entry.entityType,
    entityId: entry.entityId ?? null,
    organizationId: entry.organizationId ?? null,
    actorId: entry.actorId ?? null,
    metadata: entry.metadata,
    ipAddress: entry.client?.ipAddress ?? null,
    userAgent: entry.client?.userAgent ?? null,
    requestId: entry.client?.requestId ?? null,
  };
}

export const auditService = {
  /** Records within the caller's transaction — the audit row commits or rolls back with the change. */
  async record(db: DbClient, entry: AuditEntry): Promise<void> {
    await db.auditLog.create({ data: toData(entry) });
  },

  /** Best-effort recording outside a transaction (e.g. failed logins); never throws. */
  async recordSafe(entry: AuditEntry): Promise<void> {
    try {
      await prisma.auditLog.create({ data: toData(entry) });
    } catch (error) {
      logger.error({ err: error, action: entry.action }, 'Failed to write audit log');
    }
  },
};
