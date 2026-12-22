import { pino } from 'pino';
import { env, isProduction } from './env';

/**
 * Structured JSON logger. Sensitive values are redacted at the serializer level so that
 * passwords, tokens, cookies and connection strings can never reach log sinks.
 */
export const logger = pino({
  level: env.NODE_ENV === 'test' ? 'silent' : env.LOG_LEVEL,
  base: { service: 'keystone-api', env: env.NODE_ENV },
  timestamp: pino.stdTimeFunctions.isoTime,
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      'req.headers["x-csrf-token"]',
      'res.headers["set-cookie"]',
      '*.password',
      '*.currentPassword',
      '*.newPassword',
      '*.token',
      '*.passwordHash',
      '*.refreshToken',
      '*.accessToken',
      '*.DATABASE_URL',
      '*.DIRECT_URL',
    ],
    censor: '[REDACTED]',
  },
  ...(isProduction
    ? {}
    : {
        transport: {
          target: 'pino-pretty',
          options: {
            colorize: true,
            translateTime: 'SYS:HH:MM:ss',
            ignore: 'pid,hostname,service,env',
          },
        },
      }),
});
