import { z } from 'zod';

/** Only public, non-secret values belong here — everything in VITE_* is shipped to the browser. */
const schema = z.object({
  // An absolute URL, or a path such as /api/v1 when the API shares the SPA's origin.
  VITE_API_BASE_URL: z
    .union([z.url(), z.string().regex(/^\/(?!\/)/)])
    .default('http://localhost:4000/api/v1'),
});

const parsed = schema.safeParse(import.meta.env);
if (!parsed.success) {
  throw new Error(
    `Invalid frontend configuration: ${parsed.error.issues.map((i) => i.path.join('.')).join(', ')}`,
  );
}

export const env = { apiBaseUrl: parsed.data.VITE_API_BASE_URL.replace(/\/$/, '') };
