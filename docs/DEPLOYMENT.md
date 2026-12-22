# Deployment

## Topology

```
Browser ──▶ CDN / nginx (frontend/dist, SPA fallback, CSP) ──▶ API containers (stateless, N replicas) ──▶ Neon (pooled)
                                                                   └──▶ Stripe · SMTP
```

The API keeps no in-process session state, so it scales horizontally. Two components are per-instance: the rate-limit counters and the email job queue. See the trade-offs section in [ARCHITECTURE.md](ARCHITECTURE.md#security-controls-owasp-mapping).

## Neon

1. Create a project and database (this repository uses `claude_code_react_sass1_db`).
2. Set `DATABASE_URL` to the **pooled** connection string (its host contains `-pooler`) with `sslmode=require`.
3. Set `DIRECT_URL` to the **direct** connection string. Prisma Migrate needs it, because advisory locks don't work through PgBouncer.
4. For CI and integration tests, create a separate database such as `claude_code_react_sass1_test` and set `TEST_DATABASE_URL`. The test runner creates it automatically if your role is allowed to.
5. For least privilege, run the application with a role that has DML rights only, and keep DDL rights for the migration role used in `DIRECT_URL`.

## Docker

The images build from the repository root, because the workspaces share a lockfile.

```powershell
docker compose up --build
```

| Service    | Image                                                 | Port | Notes                                                                                                              |
| ---------- | ----------------------------------------------------- | ---- | ------------------------------------------------------------------------------------------------------------------ |
| `api`      | `backend/Dockerfile` (node:22-alpine, non-root, tini) | 4000 | Runs `prisma migrate deploy` (non-destructive), then `node dist/server.js`. Health check `/api/v1/health`          |
| `web`      | `frontend/Dockerfile` (nginx:1.27-alpine)             | 8080 | `VITE_API_BASE_URL` is a build argument. Security headers and immutable asset caching are in `frontend/nginx.conf` |
| `postgres` | optional profile `localdb`                            | 5432 | Fully local database for offline development                                                                       |

`api` reads `backend/.env` through `env_file`. In real deployments, inject secrets from your platform's secret manager instead.

## Production checklist

- [ ] `NODE_ENV=production`. This turns on `Secure` cookies and HSTS.
- [ ] Unique 48-byte random values for `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` and `COOKIE_SECRET`, stored in a secret manager. Rotating the refresh secret invalidates all refresh tokens.
- [ ] `FRONTEND_URL` lists the exact HTTPS origin(s) of the SPA.
- [ ] Serve the SPA and API on the same site (for example `app.example.com` and `api.example.com`) and set `COOKIE_DOMAIN=.example.com` if needed. `SameSite=Lax` cookies require same-site deployment.
- [ ] `TRUST_PROXY` matches the number of proxies or load balancers, so client IPs and rate limits are correct.
- [ ] Update `connect-src` in `frontend/nginx.conf` to the real API origin.
- [ ] Configure SMTP. Without it, production logs a warning and **does not send** emails.
- [ ] Run `npm run db:migrate` (or the container entrypoint) before or while rolling out new code. Never run `prisma migrate reset` against production.
- [ ] Ship logs (stdout JSON) to your aggregator. Alert on 5xx rates and `session.refresh_reuse_detected` audit events.
- [ ] Run `npm audit --omit=dev` in CI (already included in `.github/workflows/ci.yml`).
- [ ] For multiple replicas with strict global rate limits, configure a shared `express-rate-limit` store.

## Stripe billing

1. In Stripe **test mode**, create products for Starter, Professional and Enterprise, each with monthly and yearly recurring prices.
2. Set these values:

   ```
   STRIPE_SECRET_KEY=sk_test_…
   STRIPE_WEBHOOK_SECRET=whsec_…
   STRIPE_PRICE_STARTER_MONTHLY=price_…      STRIPE_PRICE_STARTER_YEARLY=price_…
   STRIPE_PRICE_PROFESSIONAL_MONTHLY=price_… STRIPE_PRICE_PROFESSIONAL_YEARLY=price_…
   STRIPE_PRICE_ENTERPRISE_MONTHLY=price_…   STRIPE_PRICE_ENTERPRISE_YEARLY=price_…
   ```

3. Add a webhook endpoint at `https://<api>/api/v1/billing/webhook` with these events: `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.paid`, `invoice.payment_failed`.
4. For local development, forward events with the Stripe CLI and copy the `whsec_` secret it prints:

   ```powershell
   stripe listen --forward-to localhost:4000/api/v1/billing/webhook
   ```

5. Enable the Customer Portal in Stripe settings for payment-method management.

Without Stripe keys the app still works fully: free plans, no-card trials, usage limits and feature gating all function. Paid checkout returns `503 BILLING_NOT_CONFIGURED`, and the UI explains that online payments are not configured.

## Email

Set `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_SECURE` and `MAIL_FROM`. In development without SMTP, verification, reset and invitation emails are written as HTML files to `backend/.mail-outbox/` (git-ignored) instead of being logged, so tokens never reach the logs.

## Static hosting alternative

`frontend/dist` is a static bundle. Any CDN works (Vercel, Netlify, Cloudflare Pages, S3 + CloudFront) as long as unknown paths are rewritten to `/index.html` and the security headers from `nginx.conf` are reproduced.
