import { z } from 'zod';

/** Only public, non-secret values belong here — everything in VITE_* is shipped to the browser. */
const schema = z.object({
  VITE_API_BASE_URL: z.url().default('http://localhost:4000/api/v1'),
});

const parsed = schema.safeParse(import.meta.env);
if (!parsed.success) {
  throw new Error(
    `Invalid frontend configuration: ${parsed.error.issues.map((i) => i.path.join('.')).join(', ')}`,
  );
}

export const env = { apiBaseUrl: parsed.data.VITE_API_BASE_URL.replace(/\/$/, '') };
