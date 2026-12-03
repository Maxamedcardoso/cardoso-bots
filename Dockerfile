# =============================================================================
# CARDOSO BOTS — Production Multi-Stage Dockerfile (Web + API Service)
# Compatible with Render.com (Free/Paid Web Service) and Docker Compose
# =============================================================================

# -----------------------------------------------------------------------------
# Stage 1: Build all monorepo workspaces + Prisma Client + React SPA
# -----------------------------------------------------------------------------
FROM node:22-bookworm-slim AS builder

RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Copy manifests first for optimal Docker layer caching
COPY package.json package-lock.json tsconfig.base.json ./
COPY packages/shared/package.json ./packages/shared/package.json
COPY packages/database/package.json ./packages/database/package.json
COPY packages/ai/package.json ./packages/ai/package.json
COPY apps/voice/package.json ./apps/voice/package.json
COPY apps/api/package.json ./apps/api/package.json
COPY apps/bot/package.json ./apps/bot/package.json
COPY apps/web/package.json ./apps/web/package.json

RUN npm ci

# Copy source code and compile Prisma client + TypeScript workspaces + Vite SPA
COPY packages ./packages
COPY apps ./apps

RUN npm run db:generate && npm run build

# -----------------------------------------------------------------------------
# Stage 2: Minimal non-root production runtime (API + Web SPA + Optional Bot)
# -----------------------------------------------------------------------------
FROM node:22-bookworm-slim AS runner

RUN apt-get update \
  && apt-get install -y --no-install-recommends ffmpeg openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

ENV NODE_ENV=production
ENV API_HOST=0.0.0.0
ENV PORT=4000
ENV SERVE_WEB_DIST=true
ENV RUN_EMBEDDED_BOT=false
ENV FFMPEG_PATH=ffmpeg

COPY package.json package-lock.json ./
COPY packages/shared/package.json ./packages/shared/package.json
COPY packages/database/package.json ./packages/database/package.json
COPY packages/ai/package.json ./packages/ai/package.json
COPY apps/voice/package.json ./apps/voice/package.json
COPY apps/api/package.json ./apps/api/package.json
COPY apps/bot/package.json ./apps/bot/package.json
COPY apps/web/package.json ./apps/web/package.json

RUN npm ci --omit=dev && npm cache clean --force

# Copy generated Prisma Client + schema + compiled workspace bundles + supervisor
COPY --from=builder /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=builder /app/node_modules/@prisma/client ./node_modules/@prisma/client
COPY --from=builder /app/packages/database/prisma ./packages/database/prisma
COPY --from=builder /app/packages/shared/dist ./packages/shared/dist
COPY --from=builder /app/packages/database/dist ./packages/database/dist
COPY --from=builder /app/packages/ai/dist ./packages/ai/dist
COPY --from=builder /app/apps/voice/dist ./apps/voice/dist
COPY --from=builder /app/apps/api/dist ./apps/api/dist
COPY --from=builder /app/apps/bot/dist ./apps/bot/dist
COPY --from=builder /app/apps/web/dist ./apps/web/dist
COPY scripts/start-prod.mjs ./scripts/start-prod.mjs

RUN mkdir -p /app/apps/api/data /app/apps/bot/data \
  && chown -R node:node /app/apps/api/data /app/apps/bot/data

USER node

EXPOSE 4000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:' + (process.env.PORT || 4000) + '/api/health').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"]

CMD ["node", "scripts/start-prod.mjs"]
