import { z } from 'zod';

export const orgIdParams = z.object({ orgId: z.uuid() });

const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, 'Slug must be at least 3 characters')
  .max(60)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lowercase letters, numbers and single hyphens');

export const createOrganizationSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(120),
  slug: slugSchema.optional(),
});
export type CreateOrganizationInput = z.infer<typeof createOrganizationSchema>;

export const updateOrganizationSchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    slug: slugSchema.optional(),
    logoUrl: z
      .url()
      .max(2048)
      .startsWith('https://', 'Logo URL must use HTTPS')
      .nullable()
      .optional(),
  })
  .refine((v) => Object.keys(v).length > 0, 'Provide at least one field to update');
export type UpdateOrganizationInput = z.infer<typeof updateOrganizationSchema>;

export const transferOwnershipSchema = z.object({ newOwnerUserId: z.uuid() });

export const deleteOrganizationSchema = z.object({
  confirmName: z.string().trim().min(1, 'Type the organization name to confirm'),
});
