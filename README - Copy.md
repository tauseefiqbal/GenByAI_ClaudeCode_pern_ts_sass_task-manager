# Keystone — Multi-tenant SaaS Platform

Keystone is a production-grade, multi-tenant SaaS foundation: organizations with strict tenant isolation, role-based access control, secure cookie-based authentication with refresh-token rotation, subscription plans with trials and Stripe billing, usage limits, audit logging, in-app notifications, and a polished responsive React dashboard. It includes **Projects**, an example tenant-owned resource that shows the patterns end to end.

| Layer    | Technology                                                                                                                                                            |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Frontend | React 19, TypeScript (strict), Vite 7, React Router 7, TanStack Query 5, Zustand 5, React Hook Form + Zod 4, Tailwind CSS 4, shadcn/ui (Radix), Lucide, Axios, Sonner |
| Backend  | Node.js 22 LTS, Express 5, TypeScript, Prisma 6, Zod 4, JWT (HttpOnly cookies), Argon2id, Helmet, CORS, express-rate-limit, Pino                                      |
| Database | PostgreSQL 17 on **Neon** (pooled runtime connection + direct migration connection)                                                                                   |
| Billing  | Stripe (test mode) behind a provider interface, with signed and idempotent webhooks                                                                                   |
| Quality  | Vitest, Supertest, React Testing Library, Playwright, ESLint 9, Prettier, GitHub Actions CI                                                                           |

---

## Contents

- [Architecture](#architecture)
- [Prerequisites](#prerequisites)
- [Getting started](#getting-started)
- [Environment configuration](#environment-configuration)
- [Database](#database)
- [Running the app](#running-the-app)
- [Testing](#testing)
- [Building and deploying](#building-and-deploying)
- [Project structure](#project-structure)
- [Further documentation](#further-documentation)

## Architecture

```
React SPA (Vite) ──HTTPS, cookies + CSRF header──▶ Express API /api/v1 ──Prisma──▶ Neon PostgreSQL
                                                     │
                                                     ├─ Stripe (Checkout, Portal, webhooks)
                                                     └─ SMTP (transactional email)
```

Every request goes through the same pipeline:

`requestId → logger → helmet → CORS → rate limit → CSRF → authenticate → loadTenant → requirePermission → validate (Zod) → controller → service → repository (Prisma) → response envelope`

- **Multi-tenancy.** Tenant routes live under `/api/v1/organizations/:orgId/...`. The `loadTenant` middleware resolves the caller's membership. Non-members get `404`, so organization IDs cannot be enumerated. Every repository query is scoped by `organizationId`, and updates use `updateMany({ where: { id, organizationId } })`, so IDOR is impossible even if a service misbehaves.
- **RBAC.** There are six roles: `SUPER_ADMIN` (platform-wide) plus `OWNER`, `ADMIN`, `MANAGER`, `MEMBER` and `VIEWER` (per organization). A database-backed role → permission matrix holds 17 permissions, and a SUPER_ADMIN can reconfigure it. A role hierarchy stops anyone from granting or modifying roles at or above their own level.
- **Auth.** Access JWTs last 15 minutes and refresh tokens are opaque and last 30 days; both live in `HttpOnly`, `SameSite=Lax` cookies that are `Secure` in production. Refresh tokens rotate on every use, and replaying a used token revokes the whole session. Nothing is ever stored in `localStorage`.

Details are in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Prerequisites

- Node.js **≥ 20.19** (22 LTS recommended; see `.nvmrc`) and npm 10
- A Neon PostgreSQL project (or any PostgreSQL 15+)
- Optional: Docker, Stripe test-mode keys, SMTP credentials

## Getting started

```powershell
npm install
```

```powershell
Copy-Item backend/.env.example backend/.env; Copy-Item frontend/.env.example frontend/.env
```

Then edit `backend/.env` (see the next section), apply migrations, seed and start:

```powershell
npm run db:migrate
```

```powershell
npm run db:seed
```

```powershell
npm run dev
```

Open http://localhost:5173. Seeded development accounts all share the password `Password123!`, which you can override with `SEED_USER_PASSWORD`:

| Email                                                     | Role                                             |
| --------------------------------------------------------- | ------------------------------------------------ |
| `admin@keystone.dev`                                      | Platform SUPER_ADMIN                             |
| `olivia.chen@example.com`                                 | Owner of _Acme Corporation_ (Professional trial) |
| `marcus.webb@example.com` / `priya.natarajan@example.com` | Acme Admin / Manager                             |
| `diego.alvarez@example.com` / `tom.becker@example.com`    | Acme Member / Viewer                             |
| `amara.okafor@example.com`                                | Owner of _Northwind Studio_ (Free)               |

> The `.npmrc` sets `legacy-peer-deps=true` to work around an npm 10 peer-resolution bug that otherwise breaks installs in this workspace.

## Environment configuration

The backend validates its environment at startup with Zod and **fails fast** with a readable list of problems. For example, it rejects secrets shorter than 32 characters, placeholder values, identical access and refresh secrets, and Stripe keys without a webhook secret.

### `backend/.env`

| Variable                                                                              | Required | Description                                                                                |
| ------------------------------------------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------ |
| `NODE_ENV`                                                                            | –        | `development` \| `test` \| `production`                                                    |
| `PORT`                                                                                | –        | API port (default `4000`)                                                                  |
| `FRONTEND_URL`                                                                        | ✔        | Comma-separated allowed CORS origins. The first one is used for links in emails            |
| `TRUST_PROXY`                                                                         | –        | Number of reverse proxies in front of the API (for correct client IPs)                     |
| `DATABASE_URL`                                                                        | ✔        | **Pooled** Neon URL (host contains `-pooler`), used at runtime                             |
| `DIRECT_URL`                                                                          | ✔        | **Direct** Neon URL (same URL without `-pooler`), used by Prisma Migrate                   |
| `TEST_DATABASE_URL`                                                                   | tests    | Isolated database for integration/E2E tests. Its name must contain `test`                  |
| `JWT_ACCESS_SECRET` / `JWT_REFRESH_SECRET` / `COOKIE_SECRET`                          | ✔        | ≥ 32 random characters each, all different                                                 |
| `ACCESS_TOKEN_TTL_MINUTES` / `REFRESH_TOKEN_TTL_DAYS`                                 | –        | Token lifetimes (15 minutes / 30 days)                                                     |
| `COOKIE_DOMAIN`                                                                       | –        | For example `.example.com` to share cookies across subdomains                              |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_SECURE`, `MAIL_FROM`    | –        | Email delivery. Without SMTP in development, emails are written to `backend/.mail-outbox/` |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_<PLAN>_<MONTHLY\|YEARLY>` | –        | Stripe test-mode integration (see [Billing](docs/DEPLOYMENT.md#stripe-billing))            |
| `JOBS_ENABLED`                                                                        | –        | Background maintenance scheduler (default `true`)                                          |

Generate a secret:

```powershell
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

### `frontend/.env`

| Variable            | Description                                              |
| ------------------- | -------------------------------------------------------- |
| `VITE_API_BASE_URL` | API base URL, for example `http://localhost:4000/api/v1` |

Never put secrets in `VITE_*` variables: they are compiled into the public JavaScript bundle. `.env` files are git-ignored, and only `.env.example` templates are committed.

## Database

The schema lives in `backend/prisma/schema.prisma`. Migrations live in `backend/prisma/migrations/`.

| Command                     | Purpose                                                                                      |
| --------------------------- | -------------------------------------------------------------------------------------------- |
| `npm run db:migrate`        | `prisma migrate deploy`: applies pending migrations. Non-destructive; use this in production |
| `npm run db:migrate:dev`    | `prisma migrate dev`: creates a new migration while developing (needs a shadow DB)           |
| `npm run db:migrate:status` | Shows the migration state of the target database                                             |
| `npm run db:seed`           | Idempotent development seed. Never deletes data and refuses to run in production             |
| `npm run db:generate`       | Regenerates the Prisma client                                                                |
| `npm run db:studio`         | Opens Prisma Studio                                                                          |

Reference data (permissions, roles, plans) is also synchronised idempotently on every API start, so a fresh production database works without running the seed. Existing role-permission customisations are preserved.

See [docs/DATABASE.md](docs/DATABASE.md) for the entity-relationship model.

## Running the app

| Command                                        | What it does                                             |
| ---------------------------------------------- | -------------------------------------------------------- |
| `npm run dev`                                  | API (`:4000`) and web (`:5173`) together with hot reload |
| `npm run dev:backend` / `npm run dev:frontend` | One side only                                            |
| `npm run lint` / `npm run lint:fix`            | ESLint across all workspaces                             |
| `npm run format` / `npm run format:check`      | Prettier                                                 |
| `npm run typecheck`                            | `tsc` for shared, backend and frontend                   |

Health endpoints: `GET /api/v1/health` (liveness) and `GET /api/v1/health/ready` (checks the database).

## Testing

| Command                 | Scope                                                                                                         |
| ----------------------- | ------------------------------------------------------------------------------------------------------------- |
| `npm run test`          | Backend and frontend unit/integration suites                                                                  |
| `npm run test:backend`  | Vitest + Supertest against the **isolated test database**                                                     |
| `npm run test:frontend` | Vitest + React Testing Library (jsdom)                                                                        |
| `npm run test:e2e`      | Playwright (desktop and mobile Chromium) against a dedicated stack on ports 4100/5174 using the test database |

Run `npm run test:e2e:install -w frontend` once to download Playwright's Chromium.

**Safety guarantees.** The backend suite refuses to start unless `TEST_DATABASE_URL` is set, differs from `DATABASE_URL`, and names a database containing `test`. On start it creates that database if needed, applies migrations, and truncates only that database before re-syncing reference data. The application database is never touched by tests.

## Building and deploying

```powershell
npm run build
```

```powershell
npm start -w backend
```

This produces `backend/dist/server.js` (an esbuild bundle) and `frontend/dist/` (static assets). Netlify setup, Docker images, `docker-compose.yml`, a production checklist and Stripe/Neon setup are covered in [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Project structure

```
├── shared/            # @keystone/shared — roles, permissions, plans, API/DTO contracts (TS source)
├── backend/
│   ├── netlify/       # function entry points (compiled code comes from src/netlify)
│   ├── prisma/        # schema.prisma, migrations/, seed.ts
│   ├── scripts/       # test-database provisioning (guarded)
│   ├── src/
│   │   ├── config/    # env validation, logger, prisma client, plans, constants
│   │   ├── middlewares/  # requestId, logging, csrf, authenticate, tenant, authorize, validate, rate limits, errors
│   │   ├── modules/   # feature modules: auth, users, organizations, members, invitations, roles,
│   │   │              # projects, billing, audit, notifications, admin, health, system
│   │   │              #   each: *.routes|controller|service|repository|schemas|mapper.ts
│   │   ├── routes/    # API router composition (/api/v1)
│   │   ├── services/  # cross-cutting services (mail)
│   │   ├── jobs/      # in-process job queue + idempotent scheduler
│   │   ├── errors/ utils/ types/
│   │   ├── app.ts     # express app factory (used by tests)
│   │   └── server.ts  # bootstrap + graceful shutdown
│   └── tests/         # unit + integration (Supertest)
├── frontend/
│   ├── e2e/           # Playwright specs
│   └── src/
│       ├── components/{ui,common,layout,forms}
│       ├── features/  # auth, organizations, dashboard, projects, members, invitations,
│       │              # billing, notifications, audit, account, admin (api.ts + hooks.ts + pages)
│       ├── layouts/ routes/ stores/ hooks/ lib/ pages/ test/
├── docs/              # ARCHITECTURE, DATABASE, API, DEPLOYMENT
├── netlify.toml       # single-site Netlify deployment (SPA + API function)
├── docker-compose.yml
└── .github/workflows/ci.yml
```

The backend uses feature modules (`src/modules/<feature>/`) instead of global `controllers/`, `services/` and `repositories/` folders. Each module keeps its route → controller → service → repository layers together, which scales better as features grow.

## Further documentation

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): auth, multi-tenancy, RBAC, billing, security model, frontend architecture
- [docs/DATABASE.md](docs/DATABASE.md): tables, relationships, indexes, constraints
- [docs/API.md](docs/API.md): endpoint reference and conventions
- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md): Netlify, Docker, Neon, Stripe, SMTP, production checklist
