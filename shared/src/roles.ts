/** Organization-scoped roles, ordered from most to least privileged. */
export const ORG_ROLES = ['OWNER', 'ADMIN', 'MANAGER', 'MEMBER', 'VIEWER'] as const;
export type OrgRole = (typeof ORG_ROLES)[number];

/** Platform-scoped roles. SUPER_ADMIN operates the whole platform. */
export const PLATFORM_ROLES = ['USER', 'SUPER_ADMIN'] as const;
export type PlatformRole = (typeof PLATFORM_ROLES)[number];

/** Numeric hierarchy used to stop users from granting roles above their own. */
export const ROLE_LEVELS: Record<OrgRole, number> = {
  OWNER: 100,
  ADMIN: 80,
  MANAGER: 60,
  MEMBER: 40,
  VIEWER: 20,
};

export const ROLE_LABELS: Record<OrgRole, string> = {
  OWNER: 'Owner',
  ADMIN: 'Admin',
  MANAGER: 'Manager',
  MEMBER: 'Member',
  VIEWER: 'Viewer',
};

export const ROLE_DESCRIPTIONS: Record<OrgRole, string> = {
  OWNER: 'Full control, including billing, deletion and ownership transfer.',
  ADMIN: 'Manage members, billing, projects and organization settings.',
  MANAGER: 'Manage projects and invite members and viewers.',
  MEMBER: 'Create projects and edit the projects they own.',
  VIEWER: 'Read-only access to organization data.',
};

/** Roles that can be assigned through invitations or role changes (OWNER is transferred, never assigned). */
export const ASSIGNABLE_ROLES: readonly OrgRole[] = ['ADMIN', 'MANAGER', 'MEMBER', 'VIEWER'];

export function isOrgRole(value: string): value is OrgRole {
  return (ORG_ROLES as readonly string[]).includes(value);
}
