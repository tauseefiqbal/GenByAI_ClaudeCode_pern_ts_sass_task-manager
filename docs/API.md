# API Reference — `/api/v1`

## Conventions

**Success envelope**

```json
{ "success": true, "message": "Projects", "data": [ … ], "meta": { "page": 1, "pageSize": 20, "total": 42, "totalPages": 3 } }
```

**Error envelope**

```json
{
  "success": false,
  "message": "Validation failed",
  "code": "VALIDATION_ERROR",
  "errors": [
    { "path": "email", "message": "Enter a valid email address", "code": "invalid_format" }
  ],
  "requestId": "4f0c…"
}
```

| Status | Meaning                                                                                                         |
| ------ | --------------------------------------------------------------------------------------------------------------- |
| 400    | Bad request, malformed JSON (`INVALID_JSON`), or invalid/used token (`TOKEN_INVALID`)                           |
| 401    | Not authenticated (`UNAUTHORIZED`, `TOKEN_EXPIRED`, `SESSION_INVALID`, `INVALID_CREDENTIALS`, `ACCOUNT_LOCKED`) |
| 402    | Plan limit or feature gate (`PLAN_LIMIT_REACHED`, `FEATURE_NOT_AVAILABLE`); `details` explains which            |
| 403    | Forbidden (`FORBIDDEN`, `CSRF_INVALID`, `EMAIL_NOT_VERIFIED`, `ROLE_HIERARCHY`, `ACCOUNT_DEACTIVATED`)          |
| 404    | Not found, including resources owned by other tenants                                                           |
| 409    | Conflict (`EMAIL_IN_USE`, `SLUG_TAKEN`, `INVITATION_EXISTS`, `USAGE_EXCEEDS_PLAN`, `CHECKOUT_REQUIRED`, …)      |
| 422    | Request validation failed                                                                                       |
| 429    | Rate limited (`RATE_LIMITED`); `RateLimit` headers follow draft-8                                               |
| 503    | Billing provider not configured (`BILLING_NOT_CONFIGURED`) or database not ready                                |

**Authentication.** Cookie-based: `ks_at` (access) and `ks_rt` (refresh). Browsers must send credentials.

**CSRF.** `POST`, `PUT`, `PATCH` and `DELETE` require the `X-CSRF-Token` header. Get its value from `GET /auth/csrf`. The Stripe webhook is exempt and uses signature verification instead.

**Lists** accept `page` (≥ 1), `pageSize` (1–100), `search`, `sortBy` (whitelisted per endpoint) and `sortOrder` (`asc`|`desc`), plus endpoint-specific filters.

**Correlation.** Every response carries `X-Request-Id`. A well-formed inbound value is honoured.

Legend: 🔓 public · 🔐 authenticated · 🏢 organization member (plus the listed permission) · 💳 plan feature · 🛡 SUPER_ADMIN

## Health and catalogue

| Method | Path            | Access | Description                                           |
| ------ | --------------- | ------ | ----------------------------------------------------- |
| GET    | `/health`       | 🔓     | Liveness                                              |
| GET    | `/health/ready` | 🔓     | Readiness (database round-trip)                       |
| GET    | `/plans`        | 🔓     | Plan catalogue (`Cache-Control: public, max-age=300`) |

## Auth — `/auth`

| Method | Path                           | Access              | Body / notes                                                                                                                                                    |
| ------ | ------------------------------ | ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/auth/csrf`                   | 🔓                  | Returns `{ csrfToken }` and sets the signed cookie                                                                                                              |
| POST   | `/auth/register`               | 🔓                  | `{ firstName, lastName, email, password, organizationName?, invitationToken? }` → 201, sets cookies. Accepting a valid invitation token also verifies the email |
| POST   | `/auth/login`                  | 🔓                  | `{ email, password }`. Lockout after 5 failures for 15 minutes                                                                                                  |
| POST   | `/auth/refresh`                | 🔓 (refresh cookie) | Rotates the refresh token. Replaying a used token revokes the session                                                                                           |
| POST   | `/auth/logout`                 | 🔓                  | Revokes the current session and clears cookies                                                                                                                  |
| POST   | `/auth/verify-email`           | 🔓                  | `{ token }`                                                                                                                                                     |
| POST   | `/auth/forgot-password`        | 🔓                  | `{ email }`. Always 200                                                                                                                                         |
| POST   | `/auth/reset-password`         | 🔓                  | `{ token, password }`. Revokes all sessions                                                                                                                     |
| GET    | `/auth/me`                     | 🔐                  | `{ user, preferences, memberships[] }`                                                                                                                          |
| POST   | `/auth/resend-verification`    | 🔐                  |                                                                                                                                                                 |
| POST   | `/auth/change-password`        | 🔐                  | `{ currentPassword, newPassword }`. Revokes other sessions                                                                                                      |
| GET    | `/auth/sessions`               | 🔐                  | Active sessions (`current` flag)                                                                                                                                |
| DELETE | `/auth/sessions/:sessionId`    | 🔐                  | Revoke one of your own sessions                                                                                                                                 |
| POST   | `/auth/sessions/revoke-others` | 🔐                  |                                                                                                                                                                 |

## Users — `/users/me`

| Method      | Path                    | Body                                                                                                            |
| ----------- | ----------------------- | --------------------------------------------------------------------------------------------------------------- |
| PATCH       | `/users/me`             | `{ firstName?, lastName?, jobTitle?, avatarUrl? (https) }`                                                      |
| GET / PATCH | `/users/me/preferences` | `{ theme?, locale?, timezone? (IANA), emailNotifications?, productUpdates?, defaultOrganizationId? }`           |
| POST        | `/users/me/deactivate`  | `{ password, reason? }`. Fails with `OWNS_ORGANIZATIONS` if the user owns organizations that have other members |

## Invitations (invitee side)

| Method | Path                                | Access | Notes                                   |
| ------ | ----------------------------------- | ------ | --------------------------------------- |
| GET    | `/invitations/token/:token`         | 🔓     | Invitation preview for the landing page |
| GET    | `/invitations`                      | 🔐     | Pending invitations for your email      |
| POST   | `/invitations/accept`               | 🔐     | `{ token }`. The email must match       |
| POST   | `/invitations/:invitationId/accept` | 🔐     | Requires a verified email               |
| POST   | `/invitations/:invitationId/reject` | 🔐     |                                         |

## Notifications — `/notifications`

| Method | Path                                                       | Notes                       |
| ------ | ---------------------------------------------------------- | --------------------------- |
| GET    | `/notifications?page&pageSize&unread=true\|false&category` | `meta.unreadCount` included |
| GET    | `/notifications/unread-count`                              | `{ count }`                 |
| POST   | `/notifications/:id/read` · `/notifications/read-all`      |                             |
| DELETE | `/notifications/:id`                                       |                             |

## Roles

| Method | Path           | Access                        |
| ------ | -------------- | ----------------------------- |
| GET    | `/roles`       | 🔐 roles with permission keys |
| GET    | `/permissions` | 🔐 permission catalogue       |

## Organizations — `/organizations`

| Method | Path                                       | Access                     | Notes                                                                       |
| ------ | ------------------------------------------ | -------------------------- | --------------------------------------------------------------------------- |
| GET    | `/organizations`                           | 🔐                         | Your memberships                                                            |
| POST   | `/organizations`                           | 🔐                         | `{ name, slug? }`. Caller becomes OWNER; FREE plan                          |
| GET    | `/organizations/:orgId`                    | 🏢                         | Your role, `roleLevel`, `permissions[]`, `features[]`, `planCode`           |
| PATCH  | `/organizations/:orgId`                    | 🏢 `organization:update`   | `{ name?, slug?, logoUrl? }`                                                |
| DELETE | `/organizations/:orgId`                    | 🏢 `organization:delete`   | `{ confirmName }`. Soft delete; blocked while a paid subscription is active |
| POST   | `/organizations/:orgId/transfer-ownership` | 🏢 `organization:transfer` | `{ newOwnerUserId }`. The previous owner becomes ADMIN                      |
| POST   | `/organizations/:orgId/leave`              | 🏢                         | Not allowed for the owner                                                   |
| GET    | `/organizations/:orgId/dashboard`          | 🏢 `organization:read`     | Counts, status breakdown, usage, recent projects and activity               |

### Members

| Method | Path                                                                           | Access              | Notes                                       |
| ------ | ------------------------------------------------------------------------------ | ------------------- | ------------------------------------------- |
| GET    | `/organizations/:orgId/members?search&role&sortBy=joinedAt\|name\|email\|role` | 🏢 `members:read`   | Paginated                                   |
| PATCH  | `/organizations/:orgId/members/:memberId`                                      | 🏢 `members:update` | `{ role }`. Role hierarchy enforced         |
| DELETE | `/organizations/:orgId/members/:memberId`                                      | 🏢 `members:remove` | Cannot remove the owner, yourself, or peers |

### Invitations (organization side)

| Method | Path                                           | Access                               | Notes                                             |
| ------ | ---------------------------------------------- | ------------------------------------ | ------------------------------------------------- |
| GET    | `/organizations/:orgId/invitations?status`     | 🏢 `members:read`                    |                                                   |
| POST   | `/organizations/:orgId/invitations`            | 🏢 `members:invite` + verified email | `{ email, role }`. Counts toward the member limit |
| POST   | `/organizations/:orgId/invitations/:id/resend` | 🏢 `members:invite`                  | New token and expiry                              |
| DELETE | `/organizations/:orgId/invitations/:id`        | 🏢 `members:invite`                  | Revoke                                            |

### Projects (example tenant resource)

| Method | Path                                                                                                                 | Access                                | Notes                                                                                                              |
| ------ | -------------------------------------------------------------------------------------------------------------------- | ------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| GET    | `/organizations/:orgId/projects?search&status&priority&sortBy=createdAt\|updatedAt\|name\|dueDate\|priority\|status` | 🏢 `projects:read`                    |                                                                                                                    |
| POST   | `/organizations/:orgId/projects`                                                                                     | 🏢 `projects:create`                  | `{ name, description?, status?, priority?, startDate?, dueDate? (YYYY-MM-DD), budgetCents? }`. Plan limit enforced |
| GET    | `/organizations/:orgId/projects/:projectId`                                                                          | 🏢 `projects:read`                    |                                                                                                                    |
| PATCH  | `/organizations/:orgId/projects/:projectId`                                                                          | 🏢 `projects:update`                  | Below MANAGER: only projects you created                                                                           |
| DELETE | `/organizations/:orgId/projects/:projectId`                                                                          | 🏢 `projects:delete`                  | Soft delete                                                                                                        |
| GET    | `/organizations/:orgId/projects/export`                                                                              | 🏢 `projects:export` 💳 `data_export` | CSV (formula-injection safe)                                                                                       |

### Billing

| Method | Path                                               | Access              | Notes                                                                                          |
| ------ | -------------------------------------------------- | ------------------- | ---------------------------------------------------------------------------------------------- |
| GET    | `/organizations/:orgId/billing/subscription`       | 🏢 `billing:read`   | Plan, status, effective plan, usage, trial availability                                        |
| GET    | `/organizations/:orgId/billing/payments`           | 🏢 `billing:read`   | Billing history                                                                                |
| POST   | `/organizations/:orgId/billing/trial`              | 🏢 `billing:manage` | `{ planCode }`. One trial per organization                                                     |
| POST   | `/organizations/:orgId/billing/checkout`           | 🏢 `billing:manage` | `{ planCode, interval: MONTH\|YEAR }` → `{ url }` (Stripe Checkout). Unverified emails allowed |
| POST   | `/organizations/:orgId/billing/change-plan`        | 🏢 `billing:manage` | Upgrade or downgrade an existing Stripe subscription; FREE cancels at period end               |
| POST   | `/organizations/:orgId/billing/cancel` · `/resume` | 🏢 `billing:manage` |                                                                                                |
| POST   | `/organizations/:orgId/billing/portal`             | 🏢 `billing:manage` | Stripe Billing Portal → `{ url }`                                                              |
| POST   | `/billing/webhook`                                 | Stripe signature    | Raw body; idempotent by event ID                                                               |

### Audit log

| Method | Path                                                                           | Access                         | Notes |
| ------ | ------------------------------------------------------------------------------ | ------------------------------ | ----- |
| GET    | `/organizations/:orgId/audit-logs?action&entityType&actorId&from&to&sortOrder` | 🏢 `audit:read` 💳 `audit_log` |       |

## Platform admin — `/admin` (🛡)

| Method | Path                                | Notes                                                                  |
| ------ | ----------------------------------- | ---------------------------------------------------------------------- |
| GET    | `/admin/stats`                      | Users, organizations, projects, subscriptions by status                |
| GET    | `/admin/users?search&status&sortBy` |                                                                        |
| PATCH  | `/admin/users/:userId/status`       | `{ status: ACTIVE\|DEACTIVATED }`. Deactivation revokes sessions       |
| GET    | `/admin/organizations?search`       | With owner, plan and counts                                            |
| PUT    | `/admin/roles/:roleId/permissions`  | `{ permissions: Permission[] }`. Owner-locked permissions are enforced |
