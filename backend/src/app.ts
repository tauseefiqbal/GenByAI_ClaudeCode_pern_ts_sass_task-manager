import express, { type Express } from 'express';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import helmet from 'helmet';
import { env } from '@/config/env';
import { API_PREFIX, CSRF_HEADER, REQUEST_ID_HEADER } from '@/config/constants';
import { requestId } from '@/middlewares/requestId';
import { httpLogger } from '@/middlewares/httpLogger';
import { csrfProtection } from '@/middlewares/csrf';
import { apiLimiter } from '@/middlewares/rateLimiters';
import { errorHandler, notFoundHandler } from '@/middlewares/errorHandler';
import { billingController } from '@/modules/billing/billing.controller';
import { apiRouter } from '@/routes';

const WEBHOOK_PATH = `${API_PREFIX}/billing/webhook`;

export function createApp(): Express {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', env.TRUST_PROXY);
  app.set('etag', 'strong');

  app.use(requestId);
  app.use(httpLogger);
  app.use(
    helmet({
      // JSON API: lock everything down; the SPA is served separately with its own CSP.
      contentSecurityPolicy: { directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } },
      crossOriginResourcePolicy: { policy: 'same-site' },
      hsts: env.NODE_ENV === 'production' ? { maxAge: 31_536_000, includeSubDomains: true } : false,
    }),
  );
  app.use(
    cors({
      origin(origin, callback) {
        // Non-browser clients (no Origin header) are allowed; browsers must match the allow-list.
        if (!origin || env.FRONTEND_URL.includes(origin)) return callback(null, true);
        return callback(null, false);
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', CSRF_HEADER, REQUEST_ID_HEADER],
      exposedHeaders: [REQUEST_ID_HEADER, 'Content-Disposition'],
      maxAge: 600,
    }),
  );
  app.use(compression());

  // Stripe webhooks need the exact raw body for signature verification — mount before JSON parsing.
  app.post(
    WEBHOOK_PATH,
    express.raw({ type: 'application/json', limit: '1mb' }),
    billingController.webhook,
  );

  app.use(express.json({ limit: '100kb' }));
  app.use(express.urlencoded({ extended: false, limit: '100kb' }));
  app.use(cookieParser(env.COOKIE_SECRET));

  app.use(API_PREFIX, apiLimiter, csrfProtection(), apiRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
