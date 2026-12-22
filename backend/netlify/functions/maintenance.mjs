// Source: backend/src/netlify/maintenance.ts.
export { default } from '../../dist/netlify/maintenance.js';

// Hourly is enough: expired trials and invitations are also rejected at request time.
export const config = { schedule: '@hourly' };
