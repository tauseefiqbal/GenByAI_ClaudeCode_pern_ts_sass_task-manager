import { z } from 'zod';

export const updateProfileSchema = z
  .object({
    firstName: z.string().trim().min(1).max(100).optional(),
    lastName: z.string().trim().min(1).max(100).optional(),
    jobTitle: z.string().trim().max(120).nullable().optional(),
    avatarUrl: z
      .url()
      .max(2048)
      .startsWith('https://', 'Avatar URL must use HTTPS')
      .nullable()
      .optional(),
  })
  .refine((v) => Object.keys(v).length > 0, 'Provide at least one field to update');

export const updatePreferencesSchema = z
  .object({
    theme: z.enum(['LIGHT', 'DARK', 'SYSTEM']).optional(),
    locale: z
      .string()
      .trim()
      .regex(/^[a-z]{2}(-[A-Z]{2})?$/, 'Invalid locale')
      .optional(),
    timezone: z
      .string()
      .trim()
      .max(64)
      .refine((tz) => {
        try {
          new Intl.DateTimeFormat('en-US', { timeZone: tz });
          return true;
        } catch {
          return false;
        }
      }, 'Invalid timezone')
      .optional(),
    emailNotifications: z.boolean().optional(),
    productUpdates: z.boolean().optional(),
    defaultOrganizationId: z.uuid().nullable().optional(),
  })
  .refine((v) => Object.keys(v).length > 0, 'Provide at least one field to update');

export const deactivateSchema = z.object({
  password: z.string().min(1, 'Password is required').max(128),
  reason: z.string().trim().max(500).optional(),
});
