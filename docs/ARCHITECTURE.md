# Architecture

## Overview

Keystone is an npm-workspaces monorepo with three packages:

| Package              | Role                                                                                                                                                                     |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `@keystone/shared`   | Framework-free TypeScript: role/permission/plan constants and DTO contracts used by both sides. Consumed as source and bundled by esbuild (backend) and Vite (frontend). |
| `@keystone/backend`  | Express 5 REST API (`/api/v1`) with Prisma on Neon PostgreSQL.                                                                                                           |
| `@keystone/frontend` | React 19 single-page app built with Vite.                                                                                                                                |

The API is stateless apart from the database. Sessions live in PostgreSQL, so any number of API instances can run behind a load balancer.

## Backend

### Request lifecycle

```
Request
  → requestId          (X-Request-Id correlation; echoed in responses and error bodies)
  → pino-http          (structured JSON logs, secrets redacted)
  → helmet             (CSP default-src 'none', nosniff, frameguard, HSTS in prod)
  → cors               (explicit allow-list from FRONTEND_URL, credentials)
  → compression
  → [Stripe webhook: raw body, before JSON parsing]
  → express.json (100 kb limit) / cookie-parser (signed)
  → apiLimiter         (per IP) → csrfProtection (unsafe methods)
  → router
      → authenticate         (JWT cookie + live session/user check)
      → loadTenant           (membership in :orgId → req.tenant)
      → requirePermission(…) (RBAC) / requireFeature(…) (plan entitlement)
      → validate({ params, query, body })  (Zod; strips unknown keys)
      → controller → service → repository → Prisma
  → response envelope { success, message, data, meta? }
  → notFoundHandler / errorHandler { success:false, message, code, errors[], requestId }
```

### Module layout

Each feature in `src/modules/<feature>/` contains:

- **schemas** – Zod request schemas. These are the only way input enters the system, and they whitelist fields, which prevents mass assignment.
- **controller** – HTTP only: reads validated input and calls a service.
- **service** – business rules, authorization beyond coarse RBAC (role hierarchy, resource ownership), transactions, audit logging and notifications.
- **repository** – Prisma queries. Each one accepts a `DbClient` (the root client or a transaction client), so it can join a caller's transaction.
- **mapper** – explicit allow-list DTO mapping, so password hashes and security counters can never be serialized.

### Error handling

Expected failures throw `AppError` subclasses (`ValidationError`, `ForbiddenError`, `PaymentRequiredError`, and so on). The central handler maps Zod errors to 422, Prisma `P2002` to 409, `P2025` to 404, malformed JSON to 400, and everything else to a generic 500 that is logged with its request ID. Stack traces are never sent to clients.

### Background work

- `jobs/queue.ts`: an in-process queue with retry and backoff, used for email delivery so requests never wait on SMTP.
- `jobs/scheduler.ts`: idempotent periodic tasks: expire lapsed trials, expire invitations, purge stale tokens and sessions. They are safe to run on several instances at once. At scale, move them to a dedicated worker or cron.

## Authentication

| Token   | Format                                                                                       | Storage                                                               | Lifetime         |
| ------- | -------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- | ---------------- |
| Access  | HS256 JWT `{sub, sid, iat, exp, iss, aud}`                                                   | `ks_at` cookie, HttpOnly, path `/`                                    | 15 minutes       |
| Refresh | 384-bit random opaque string; only its HMAC-SHA256 (pepper = `JWT_REFRESH_SECRET`) is stored | `ks_rt` cookie, HttpOnly, path `/api/v1/auth`                         | 30 days, sliding |
| CSRF    | 256-bit random string                                                                        | `ks_csrf` signed HttpOnly cookie, echoed in the `X-CSRF-Token` header | per browser      |

- **Session validation.** Every authenticated request checks that the session row is not revoked or expired, that the user is `ACTIVE`, and that the token was issued after the last password change. Revocation, deactivation and password changes therefore take effect immediately.
- **Rotation and reuse detection.** Each refresh atomically marks the presented token as used (`updateMany … where usedAt IS NULL`) and issues a new one. If an already-used token is presented more than 20 seconds later, the whole session is revoked, the event is audited, and the user gets a security notification. Inside the 20-second grace window the request returns `REFRESH_ROTATED` without revoking anything, which covers concurrent requests from several tabs.
- **Passwords.** Argon2id (19 MiB memory, 2 iterations, 1 lane) with transparent rehashing. The policy is 10–128 characters with at least one letter and one number. After 5 failed attempts the account locks for 15 minutes. Login attempts with unknown emails still run a dummy verification, so response timing does not reveal which emails exist.
- **Email verification, password reset and invitations.** These use single-use 256-bit tokens, stored as SHA-256 hashes, with expiries (48 hours, 60 minutes and 7 days). Requesting a new token invalidates the previous one. A password reset revokes all sessions. A password change revokes all sessions except the current one. Forgot-password always returns the same response, whether or not the account exists.
- **Frontend.** Axios sends cookies (`withCredentials`) and the in-memory CSRF token. On a `401` it makes one shared `/auth/refresh` call, then replays the original request. Route guards (`RequireAuth`, `RequireOrg`, `RequirePermission`) are for UX only; the API enforces everything independently.

## Multi-tenancy

- Tenant-owned tables (`organization_members`, `invitations`, `subscriptions`, `payments`, `projects`, `audit_logs`, `notifications`) all carry `organization_id` with a foreign key.
- Tenant routes are nested under `/organizations/:orgId`. `loadTenant` resolves the membership in a single query (role plus permission keys) and returns **404** for non-members.
- Repositories always filter by `organizationId`. Mutations use `updateMany({ where: { id, organizationId, deletedAt: null } })` and check the affected count. Even a forged ID inside the caller's own organization path cannot reach another tenant's row; the integration tests prove this (`tests/integration/tenancy.test.ts`).
- A user's _default organization_ preference only accepts organizations the user belongs to.
- SUPER_ADMIN users can open any organization for support. Their actions are audited like everyone else's.

## Authorization (RBAC)

- `roles` holds the system roles with a numeric `level` (OWNER 100 → VIEWER 20). `permissions` holds 17 permission keys, and `role_permissions` is the editable matrix (see `shared/src/permissions.ts` for the defaults).
- `requirePermission(...)` checks the permissions resolved for the caller's role in the current organization.
- Service-level rules add to this:
  - Invitations and role changes may only assign roles **below** the actor's level. `OWNER` is never assignable; ownership changes only through transfer.
  - Members can only be managed by actors with a strictly higher level, and nobody can modify the owner.
  - Below `MANAGER`, `projects:update` applies only to projects the user created.
  - The OWNER role keeps a locked set of permissions, so an admin cannot lock themselves out.
- SUPER_ADMIN is a platform role (`users.platform_role`). It unlocks `/api/v1/admin/*`: stats, user activation, organization listing and role-permission editing.

## Billing and entitlements

- **Plans** (`subscription_plans`) are synced from `src/config/plans.ts` at startup: Free, Starter, Professional and Enterprise, with member and project limits and feature flags (`audit_log`, `data_export`). Stripe price IDs come from the environment.
- **One subscription per organization.** New organizations start on Free/ACTIVE. The _effective_ plan is the subscribed plan when the status is ACTIVE, TRIALING or PAST_DUE and any local trial has not lapsed. Otherwise it is Free.
- **Usage tracking.** Members plus pending invitations, and non-deleted projects, are counted live against the limits. `assertWithinLimit` returns `402 PLAN_LIMIT_REACHED`, and `requireFeature` returns `402 FEATURE_NOT_AVAILABLE`.
- **Trials.** There is one no-card trial per organization (`organizations.trial_used_at`, claimed atomically). Expired trials revert to Free through the scheduler, and entitlements drop immediately, even before the scheduler runs.
- **Stripe integration** (`modules/billing/stripe.provider.ts`):
  - Checkout Sessions handle new paid subscriptions.
  - In-place price changes with proration handle upgrades and downgrades. Downgrades are blocked when current usage exceeds the target plan's limits.
  - Cancellation happens at period end. Resume undoes a scheduled cancellation.
  - The Billing Portal manages payment methods.
- **Webhooks** (`POST /api/v1/billing/webhook`) verify the signature against the raw body. Each event ID is claimed in `webhook_events` before processing: duplicate deliveries are acknowledged without reprocessing, and failed ones are marked `FAILED` and retried by Stripe. Subscription state is only ever written from Stripe objects, so the app never invents a paid state or a payment. With no Stripe keys configured, checkout returns `503 BILLING_NOT_CONFIGURED` and the UI explains why.

## Audit log and notifications

- `auditService.record(tx, …)` writes inside the same transaction as the change it describes. `recordSafe` is a best-effort write used for events outside a transaction, such as failed logins and logouts. Each entry records the actor, organization, action, entity, JSON metadata (never secrets), IP address, user agent and request ID. About 35 actions are defined in `AuditAction`.
- Notifications are user-scoped, every query filters by `userId`, and they carry a category (SYSTEM, ORGANIZATION, INVITATION, BILLING, SECURITY, PROJECT) and read/unread state. They support pagination, filtering, mark-read and mark-all-read (applied optimistically in the UI) and deletion.

## Security controls (OWASP mapping)

| Risk                         | Control                                                                                                                                                                      |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Broken access control / IDOR | Tenant middleware, organization-scoped repositories, RBAC, role hierarchy, ownership checks, 404 for foreign resources, integration tests                                    |
| Cryptographic failures       | Argon2id; hashed single-use tokens; HMAC-peppered refresh tokens; `Secure` cookies and HSTS in production                                                                    |
| Injection                    | Prisma parameterised queries only (the single raw statement uses a tagged template); whitelisted sort fields; Zod validation; CSV formula-injection neutralisation on export |
| Insecure design              | Fail-fast env validation; plan limits enforced server-side; transactions for multi-step operations                                                                           |
| Misconfiguration             | Helmet, strict CORS allow-list, `x-powered-by` disabled, 100 kb body limit, generic 500 errors                                                                               |
| Vulnerable components        | `npm audit` in CI; overrides pin patched transitive versions                                                                                                                 |
| Authentication failures      | Lockout, per-IP+email rate limits, session revocation, rotation with reuse detection, password-change invalidation                                                           |
| Integrity failures           | Stripe signature verification and idempotent webhooks                                                                                                                        |
| Logging failures             | Structured audit and access logs with request IDs; secrets, cookies and tokens redacted                                                                                      |
| CSRF / XSS                   | SameSite cookies + synchronizer token + CORS; React escaping; no `dangerouslySetInnerHTML`; HTTPS-only avatar/logo URLs; CSP on API and SPA                                  |

**Known trade-offs.** The rate limiter and job queue are in-memory. Use a shared store (for example Redis) and a durable queue once you run several instances with strict global limits or need guaranteed email delivery.

## Frontend

- **State.** TanStack Query owns all server state: hierarchical `queryKeys` with every organization key prefixed by `['org', orgId]`, targeted invalidation, `keepPreviousData` for paginated tables, and optimistic updates for project deletion, notifications and preferences. Zustand holds client-only state: theme, collapsed sidebar, mobile drawer, and the selected organization _id_. React Hook Form with Zod resolvers handles forms, and server-side field errors are mapped back onto inputs.
- **Routing.** `createBrowserRouter` with lazy, code-split pages, guard routes, `handle.crumb` breadcrumbs, and URL-synchronised list state (`useListParams`), so filtered views are shareable.
- **UI.** shadcn/ui-style components on Radix primitives with Tailwind v4 design tokens (OKLCH, light and dark), Inter font, skeleton/empty/error states everywhere, accessible labels, `aria-sort`, a skip link, keyboard-navigable menus and dialogs, and reduced-motion support.
- **Resilience.** A root error boundary plus a per-route boundary that resets on navigation; a global mutation error toast with per-mutation opt-out; no retries on 4xx responses.
