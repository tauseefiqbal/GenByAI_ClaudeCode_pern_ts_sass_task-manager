import type { AuditLogDto } from '@keystone/shared';

const PHRASES: Record<string, (m: Record<string, unknown>) => string> = {
  'organization.created': () => 'created the organization',
  'organization.updated': () => 'updated organization settings',
  'organization.ownership_transferred': () => 'transferred ownership',
  'member.invited': (m) =>
    `invited ${String(m.email ?? 'a member')} as ${String(m.role ?? '').toLowerCase()}`,
  'member.invitation_revoked': (m) => `revoked the invitation for ${String(m.email ?? 'a member')}`,
  'member.invitation_resent': (m) => `resent the invitation to ${String(m.email ?? 'a member')}`,
  'member.joined': () => 'joined the organization',
  'member.invitation_rejected': () => 'declined an invitation',
  'member.role_changed': (m) =>
    `changed ${String(m.email ?? 'a member')}'s role to ${String(m.to ?? '').toLowerCase()}`,
  'member.removed': (m) => `removed ${String(m.email ?? 'a member')}`,
  'member.left': () => 'left the organization',
  'project.created': (m) => `created project “${String(m.name ?? '')}”`,
  'project.updated': () => 'updated a project',
  'project.deleted': (m) => `deleted project “${String(m.name ?? '')}”`,
  'project.exported': (m) => `exported ${String(m.count ?? '')} projects`,
  'subscription.trial_started': (m) => `started a ${String(m.plan ?? '').toLowerCase()} trial`,
  'subscription.changed': (m) => `changed the plan to ${String(m.to ?? '').toLowerCase()}`,
  'subscription.canceled': () => 'canceled the subscription',
  'subscription.resumed': () => 'resumed the subscription',
  'subscription.trial_ended': () => 'trial ended',
  'payment.succeeded': () => 'payment succeeded',
  'payment.failed': () => 'payment failed',
};

export function describeAudit(entry: Pick<AuditLogDto, 'action' | 'metadata'>): string {
  const fn = PHRASES[entry.action];
  return fn ? fn(entry.metadata ?? {}) : entry.action.replace(/[._]/g, ' ');
}
