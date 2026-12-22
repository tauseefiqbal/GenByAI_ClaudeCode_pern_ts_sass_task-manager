import { z } from 'zod';
import { ASSIGNABLE_ROLES, ORG_ROLES } from '@keystone/shared';
import { listQuerySchema } from '@/utils/pagination';

export const memberParams = z.object({ orgId: z.uuid(), memberId: z.uuid() });

export const listMembersQuery = listQuerySchema(
  ['joinedAt', 'name', 'email', 'role'] as const,
  'joinedAt',
).extend({
  role: z.enum(ORG_ROLES).optional(),
});
export type ListMembersQuery = z.infer<typeof listMembersQuery>;

export const updateMemberSchema = z.object({
  role: z.enum(ASSIGNABLE_ROLES as [string, ...string[]]),
});
