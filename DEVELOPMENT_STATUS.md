# CARDOSO BOTS — Development Status

**Last Updated:** 2026-12-01  
**Current Phase:** Phase 3 — Central Bot Engine  
**Overall Progress:** 3 / 8 Phases Complete

---

## Phase Summary Matrix

| Phase | Name | Status | Verification Notes |
|---|---|---|---|
| **Phase 1** | Foundation (Monorepo, Git, Website, Marketplace, Docs, Base API) | **Completed & Verified** | Verified build, typecheck, tests, and live API smoke test |
| **Phase 2** | Authentication (Discord OAuth2, User Accounts, Sessions, Permissions) | **Completed & Verified** | Verified scrypt, HttpOnly sessions, Discord OAuth2 CSRF + AES-256-GCM, RBAC, and tenant isolation |
| **Phase 3** | Central Bot Engine (Discord.js, PostgreSQL, Prisma, Modular Registry) | **Completed & Verified** | Verified `prisma validate`, `prisma generate`, 5-workspace build & typecheck, 28/28 tests, and live API/Bot smoke tests |
| **Phase 4** | Core Bots & Free-First Central AI Engine | **Next (Awaiting Approval)** | Do not start until Phase 3 is reviewed & approved |
| **Phase 5** | Voice AI Pipeline & Authorized Music | Planned | — |
| **Phase 6** | Customer Dashboard & Analytics | Planned | — |
| **Phase 7** | Admin Dashboard & RBAC Monitoring | Planned | — |
| **Phase 8** | Full Testing, Security Audit & Docker/Nginx Deployment | Planned | — |

---

## Phase 3 Deliverables Completed

1. **PostgreSQL Database & Prisma ORM (`packages/database`, `docker-compose.postgres.yml`)**
   - Full normalized 16-table PostgreSQL schema in `packages/database/prisma/schema.prisma` (`User`, `AdminRoleAssignment`, `Session`, `OAuthState`, `DiscordAccount`, `Server`, `UserServerAccess`, `BotInstallation`, `BotConfiguration`, `AiProviderConfig`, `ConversationSession`, `UsageRecord`, `ModerationLog`, `SupportTicket`, `AnalyticsSnapshot`, `JobRunLog`, `SupportInquiry`).
   - Lightweight 256MB RAM `postgres:16-alpine` Docker Compose file (`docker-compose.postgres.yml`) tailored for 8GB RAM Windows laptops (`npm run db:up`, `npm run db:push`, `npm run db:down`).
   - Production `PrismaAuthStore` & `PrismaBotConfigStore` activate automatically whenever PostgreSQL is reachable via `DATABASE_URL`; transparently reports `local-file-fallback` when PostgreSQL is stopped locally.
2. **Discord.js v14 Modular Central Bot Engine (`apps/bot`)**
   - Independent startable workspace (`npm run dev:bot`) using minimal least-privilege intents (`GatewayIntentBits.Guilds`).
   - `ModularBotRegistry` registers all **10 canonical CARDOSO bots**, builds Discord REST v10 slash commands, enforces per-server `enabled` module gating, and enforces `Manage Server` / `Administrator` checks on `/cardoso toggle`.
   - Core engine slash commands (`/cardoso ping`, `/cardoso status`, `/cardoso modules`, `/cardoso toggle`) + official Discord REST command deployment script (`npm run bot:deploy`).
   - Graceful startup guard if `DISCORD_BOT_TOKEN` is not yet configured in `.env`.
3. **Tenant-Isolated Configuration Management API (`apps/api`)**
   - `GET /api/servers/:guildId/bots` — Lists all 10 bots with per-server `enabled` state, validated settings, `botPresent` flag, `storageEngine`, and official Discord Bot Invite URL.
   - `PUT /api/servers/:guildId/bots/:botId` — Strictly validates settings against each bot's declared config schema and persists with tenant isolation (`requireAuth` + `requireGuildAccess`).
   - `GET /api/platform/engine` — Exposes real Phase 3 storage engine, registered module count, token readiness, and live background job telemetry.
4. **Structured Redacting Logger & Background Job Scheduler (`packages/database`)**
   - `createLogger` automatically redacts tokens, passwords, secrets, API keys, cookies, and Bearer headers across nested context objects.
   - `BackgroundJobScheduler` runs overlap-protected periodic tasks (`session-and-state-cleanup`, `engine-health-heartbeat`, `bot-gateway-heartbeat`) with error isolation and live status reporting.
5. **Server Bot Configuration & Invite UI (`apps/web`)**
   - Connected servers on `/account` now feature real **Configure Bots** controls opening `ServerBotConfigPanel` with live **Invite Bot to Server** link, ON/OFF toggles, editable config fields, and live save persistence.

---

## Phase 3 Verification Evidence (2026-12-01)

- `npm run db:validate` — **Passed** (`packages/database/prisma/schema.prisma is valid`)
- `npm run db:generate` — **Passed** (`Generated Prisma Client v5.22.0 in 1.06s`)
- `npm run build` — **Passed** (all 5 workspaces: `shared`, `database`, `api`, `bot`, `web` bundle `94.92 kB` gzip)
- `npm run typecheck` — **Passed** (`0` TypeScript errors across all 5 workspaces)
- Automated Test Suites — **28 / 28 Passed**:
  - `@cardoso/shared` (`vitest run`) — **3 / 3 Passed**
  - `@cardoso/database` (`vitest run`) — **3 / 3 Passed**
  - `@cardoso/api` (`vitest run` + `supertest`) — **11 / 11 Passed**
  - `@cardoso/bot` (`vitest run`) — **4 / 4 Passed**
  - `@cardoso/web` (`vitest run` + React Testing Library) — **7 / 7 Passed**
- Live Startup & HTTP Smoke Tests — **Passed**:
  - `node apps/bot/dist/index.js` — clean structured JSON warning when `DISCORD_BOT_TOKEN` unset (exit 0)
  - `node apps/api/dist/index.js` (isolated port `4099`) — `HEALTH=ok PHASE=3 ENGINE=local-file-fallback MODULES=10 JOBS=2`
