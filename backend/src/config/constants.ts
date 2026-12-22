export const API_PREFIX = '/api/v1';

export const COOKIE_NAMES = {
  accessToken: 'ks_at',
  refreshToken: 'ks_rt',
  csrf: 'ks_csrf',
} as const;

export const CSRF_HEADER = 'x-csrf-token';
export const REQUEST_ID_HEADER = 'x-request-id';

export const SECURITY = {
  maxFailedLogins: 5,
  lockoutMinutes: 15,
  emailVerificationTtlHours: 48,
  passwordResetTtlMinutes: 60,
  invitationTtlDays: 7,
  refreshReuseGraceSeconds: 20,
} as const;

export const PAGINATION = {
  defaultPageSize: 20,
  maxPageSize: 100,
} as const;
