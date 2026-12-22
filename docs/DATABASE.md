# Database

PostgreSQL 17 on Neon, managed with Prisma 6. Source of truth: `backend/prisma/schema.prisma`. Initial migration: `backend/prisma/migrations/20261217120000_init/`.

**Conventions**

- UUID primary keys and `snake_case` table and column names (`@@map` / `@map`).
- `timestamptz(3)` timestamps. Every table has `created_at`; mutable tables also have `updated_at`.
- Emails are stored lower-case, enforced by a CHECK constraint.
- Soft deletion (`deleted_at`) applies to `organizations` and `projects`. A deleted organization's slug is renamed so the slug can be reused.

## Connections

| Variable            | Used by                   | Neon endpoint                                        |
| ------------------- | ------------------------- | ---------------------------------------------------- |
| `DATABASE_URL`      | Application runtime       | **Pooled** (`…-pooler…`, PgBouncer transaction mode) |
| `DIRECT_URL`        | `prisma migrate`          | Direct (non-pooled)                                  |
| `TEST_DATABASE_URL` | Integration and E2E tests | A separate database whose name contains `test`       |

## Entity relationships

```mermaid
erDiagram
  users ||--o| user_preferences : has
  users ||--o{ sessions : has
  sessions ||--o{ refresh_tokens : rotates
  users ||--o{ verification_tokens : has
  users ||--o{ organization_members : "is member"
  organizations ||--o{ organization_members : has
  roles ||--o{ organization_members : grants
  roles ||--o{ role_permissions : has
  permissions ||--o{ role_permissions : in
  organizations ||--o{ invitations : has
  roles ||--o{ invitations : offers
  users ||--o{ organizations : owns
  organizations ||--o| subscriptions : has
  subscription_plans ||--o{ subscriptions : priced_by
  organizations ||--o{ payments : billed
  subscriptions ||--o{ payments : for
  organizations ||--o{ audit_logs : records
  users ||--o{ audit_logs : acts
  users ||--o{ notifications : receives
  organizations ||--o{ projects : owns
  users ||--o{ projects : creates
```

## Tables

| Table                  | Purpose                                                                  | Key constraints and indexes                                                                                                                 |
| ---------------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `users`                | Accounts: platform role, status, lockout counters, `password_changed_at` | `email` unique + lowercase CHECK; index `status`                                                                                            |
| `user_preferences`     | Theme, locale, timezone, notification flags, default organization        | `user_id` unique (1:1, cascade); `default_organization_id` SET NULL                                                                         |
| `sessions`             | One row per signed-in device                                             | index (`user_id`, `revoked_at`), `expires_at`; cascade on user delete                                                                       |
| `refresh_tokens`       | HMAC-hashed rotating refresh tokens                                      | `token_hash` unique; `used_at` marks rotation; cascade on session delete                                                                    |
| `verification_tokens`  | Email verification and password reset (SHA-256 hashed, single use)       | `token_hash` unique; index (`user_id`, `type`)                                                                                              |
| `organizations`        | Tenants                                                                  | `slug` unique; `owner_id` RESTRICT (an owner cannot be hard-deleted while owning); `trial_used_at`; soft delete                             |
| `roles`                | System roles (OWNER…VIEWER) with `level`                                 | `key` unique                                                                                                                                |
| `permissions`          | Permission catalogue                                                     | `key` unique                                                                                                                                |
| `role_permissions`     | Configurable role → permission matrix                                    | composite PK (`role_id`, `permission_id`), cascade                                                                                          |
| `organization_members` | User ↔ organization membership with role                                 | unique (`organization_id`, `user_id`); `role_id` RESTRICT; index `user_id`                                                                  |
| `invitations`          | Email invitations with a hashed token and status lifecycle               | `token_hash` unique; **partial unique index** (`organization_id`, `email`) `WHERE status='PENDING'`                                         |
| `subscription_plans`   | Plan catalogue, limits, features, Stripe price IDs                       | `code` unique; non-negative price CHECK                                                                                                     |
| `subscriptions`        | Current subscription per organization                                    | `organization_id` unique; Stripe customer and subscription IDs unique; index (`status`, `trial_ends_at`)                                    |
| `payments`             | Billing history (no card data, provider references only)                 | `stripe_invoice_id` unique (idempotent upsert); index (`organization_id`, `created_at DESC`)                                                |
| `webhook_events`       | Webhook idempotency ledger                                               | unique (`provider`, `event_id`)                                                                                                             |
| `audit_logs`           | Immutable activity trail                                                 | index (`organization_id`, `created_at DESC`), (`actor_id`, `created_at DESC`), `action`; FKs SET NULL so the history survives deletions     |
| `notifications`        | Per-user in-app notifications                                            | index (`user_id`, `read_at`, `created_at DESC`)                                                                                             |
| `projects`             | Example tenant-owned resource                                            | index (`organization_id`, `deleted_at`, `created_at DESC`), (`organization_id`, `status`); CHECKs for non-negative budget and ordered dates |

## Referential actions

- **Cascade**: tenant children (members, invitations, subscription, payments, projects) follow their organization. Auth artifacts (sessions, tokens, preferences, notifications) follow their user.
- **Restrict**: deleting a role still referenced by members or invitations, a plan still used by subscriptions, or a user who owns organizations.
- **Set null**: audit-log actor and organization, project creator, invitation inviter, and default-organization preference.

## Transactions

Multi-step writes run in `prisma.$transaction`:

- Registration: user, preferences, optional organization, optional invitation acceptance, session.
- Organization creation: organization, OWNER membership, FREE subscription, audit entry.
- Invitation acceptance: conditional status transition, membership, audit entry, notifications.
- Role changes, ownership transfer, refresh-token rotation, trial start, and Stripe state sync.

Audit entries are written inside the same transaction as the change they record.

## Migrations and seed

- Production: `npm run db:migrate` runs `prisma migrate deploy`. It only applies new migrations and never resets.
- Development: `npm run db:migrate:dev -w backend -- --name <change>` creates a migration.
- `npm run db:seed` is idempotent (upserts by natural keys) and refuses `NODE_ENV=production` unless `ALLOW_PRODUCTION_SEED=true`. It seeds 8 users, 2 organizations, 10 projects, an invitation and notifications. The paid organization is seeded as a **trial**; no payments are fabricated.
- Reference data (roles, permissions, plans) is also synced on every API boot. Role permissions are only defaulted when a role is first created, so customisations survive.
