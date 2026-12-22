import type { OrgRole } from './roles';

export const PERMISSIONS = {
  'organization:read': { group: 'Organization', description: 'View organization details' },
  'organization:update': { group: 'Organization', description: 'Update organization settings' },
  'organization:delete': { group: 'Organization', description: 'Delete the organization' },
  'organization:transfer': {
    group: 'Organization',
    description: 'Transfer organization ownership',
  },
  'members:read': { group: 'Members', description: 'View members and invitations' },
  'members:invite': { group: 'Members', description: 'Invite new members' },
  'members:update': { group: 'Members', description: 'Change member roles' },
  'members:remove': { group: 'Members', description: 'Remove members' },
  'projects:read': { group: 'Projects', description: 'View projects' },
  'projects:create': { group: 'Projects', description: 'Create projects' },
  'projects:update': { group: 'Projects', description: 'Edit projects' },
  'projects:delete': { group: 'Projects', description: 'Delete projects' },
  'projects:export': { group: 'Projects', description: 'Export project data' },
  'billing:read': { group: 'Billing', description: 'View subscription, usage and invoices' },
  'billing:manage': { group: 'Billing', description: 'Change plans and payment settings' },
  'audit:read': { group: 'Security', description: 'View the audit log' },
  'roles:read': { group: 'Security', description: 'View roles and permissions' },
} as const;

export type Permission = keyof typeof PERMISSIONS;
export const PERMISSION_KEYS = Object.keys(PERMISSIONS) as Permission[];

const ALL = PERMISSION_KEYS;

/**
 * Default role → permission matrix. This is the seed for the RolePermission table;
 * at runtime the database is the source of truth and SUPER_ADMINs can reconfigure it.
 */
export const DEFAULT_ROLE_PERMISSIONS: Record<OrgRole, readonly Permission[]> = {
  OWNER: ALL,
  ADMIN: ALL.filter((p) => p !== 'organization:delete' && p !== 'organization:transfer'),
  MANAGER: [
    'organization:read',
    'members:read',
    'members:invite',
    'projects:read',
    'projects:create',
    'projects:update',
    'projects:delete',
    'projects:export',
    'billing:read',
    'audit:read',
    'roles:read',
  ],
  MEMBER: [
    'organization:read',
    'members:read',
    'projects:read',
    'projects:create',
    'projects:update',
    'roles:read',
  ],
  VIEWER: ['organization:read', 'members:read', 'projects:read', 'roles:read'],
};

/** Permissions that are never removable from OWNER, protecting against lock-out. */
export const OWNER_LOCKED_PERMISSIONS: readonly Permission[] = [
  'organization:read',
  'organization:update',
  'organization:delete',
  'organization:transfer',
  'members:read',
  'members:update',
  'billing:read',
  'billing:manage',
];
