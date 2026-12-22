import { z } from 'zod';
import { ASSIGNABLE_ROLES } from '@keystone/shared';
import { emailSchema } from '@/modules/auth/auth.schemas';

export const createInvitationSchema = z.object({
  email: emailSchema,
  role: z.enum(ASSIGNABLE_ROLES as [string, ...string[]]),
});

export const listInvitationsQuery = z.object({
  status: z.enum(['PENDING', 'ACCEPTED', 'REJECTED', 'REVOKED', 'EXPIRED']).optional(),
});

export const orgInvitationParams = z.object({ orgId: z.uuid(), invitationId: z.uuid() });
export const invitationIdParams = z.object({ invitationId: z.uuid() });
export const invitationTokenParams = z.object({ token: z.string().min(20).max(200) });
export const invitationTokenBody = z.object({ token: z.string().min(20).max(200) });
