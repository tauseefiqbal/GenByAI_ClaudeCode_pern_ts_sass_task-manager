/**
 * Environment defaults for Netlify. Import this BEFORE anything that loads `@/config/env`.
 *
 * NODE_ENV is set here rather than in the Netlify UI because a UI value also applies to the build,
 * where it would make `npm install` skip the devDependencies the build needs.
 */
const isNetlifyDev = process.env.NETLIFY_DEV === 'true';

Object.assign(process.env, {
  NODE_ENV: isNetlifyDev ? 'development' : 'production',
  // The function adapter is the single trusted proxy; it sets X-Forwarded-For from Netlify's IP.
  TRUST_PROXY: '1',
});

// Netlify provides URL (the site's primary address) at build time and at runtime.
if (!process.env.FRONTEND_URL && process.env.URL) process.env.FRONTEND_URL = process.env.URL;
