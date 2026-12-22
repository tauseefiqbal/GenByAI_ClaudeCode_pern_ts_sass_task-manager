import type { OrgRole, Permission, PlatformRole } from '@keystone/shared';

declare global {
  namespace Express {
    interface AuthContext {
      userId: string;
      sessionId: string;
      email: string;
      platformRole: PlatformRole;
      emailVerified: boolean;
    }

    interface TenantContext {
      organizationId: string;
      membershipId: string | null; // null when a SUPER_ADMIN accesses an org they are not a member of
      role: OrgRole;
      roleLevel: number;
      permissions: ReadonlySet<Permission>;
      ownerId: string;
    }

    interface Request {
      id: string;
      auth?: AuthContext;
      tenant?: TenantContext;
      rawBody?: Buffer;
      /** Query parameters after Zod validation/coercion (Express 5 makes req.query read-only). */
      validatedQuery?: unknown;
    }
  }
}

export {};
