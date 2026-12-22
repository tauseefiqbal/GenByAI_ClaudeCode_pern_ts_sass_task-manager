# syntax=docker/dockerfile:1.7
# Build context: repository root (npm workspaces).

FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
COPY shared/package.json shared/
COPY backend/package.json backend/
COPY backend/prisma backend/prisma
COPY frontend/package.json frontend/
RUN npm ci --workspace @keystone/backend --include-workspace-root --ignore-scripts \
 && (cd backend && npx prisma generate) \
 && npm rebuild argon2

FROM deps AS build
COPY tsconfig.base.json ./
COPY shared shared
COPY backend backend
RUN npm run build -w backend

FROM node:22-alpine AS runtime
ENV NODE_ENV=production
WORKDIR /app
RUN apk add --no-cache tini && addgroup -S app && adduser -S app -G app
COPY --from=deps --chown=app:app /app/node_modules ./node_modules
COPY --from=build --chown=app:app /app/backend/dist ./backend/dist
COPY --from=build --chown=app:app /app/backend/prisma ./backend/prisma
COPY --from=build --chown=app:app /app/backend/package.json ./backend/package.json
WORKDIR /app/backend
USER app
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s CMD wget -qO- http://127.0.0.1:4000/api/v1/health || exit 1
# Apply pending migrations (non-destructive `migrate deploy`), then start the API.
ENTRYPOINT ["/sbin/tini", "--"]
CMD ["sh", "-c", "npx prisma migrate deploy && node dist/server.js"]
