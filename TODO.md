# CARDOSO BOTS — Engineering TODO Backlog

## Phase 1 — Foundation
- [x] Inspect workspace and Windows development environment
- [x] Initialize Git repository (`main`) and npm workspaces monorepo
- [x] Create `@cardoso/shared` with all 10 modular bot specs & phase manifests
- [x] Create `@cardoso/api` Express TypeScript foundation with security middleware & real support endpoint
- [x] Build `@cardoso/web` responsive futuristic UI with EN/SO/AR switcher, Marketplace, 10 Bot Detail pages, Docs, About, Contact, and Auth Gateway
- [x] Write `README.md`, `ARCHITECTURE.md`, `DEVELOPMENT_STATUS.md`, `TODO.md`, `.env.example`, and `docs/`
- [x] Run `npm install`, `npm run build`, `npm run typecheck`, `npm test`, and verify live HTTP + UI

## Phase 2 — Authentication
- [x] Design swappable `AuthStore` repository interface + atomic `FileAuthStore` (ready for Prisma swap in Phase 3)
- [x] Implement Discord OAuth2 authorization & callback flow with single-use CSRF state validation and AES-256-GCM token encryption
- [x] Implement user registration/login with memory-hard `scrypt` password hashing
- [x] Implement SHA-256 hashed HttpOnly session management, active session listing, and logout / logout-all revocation
- [x] Implement connected Discord server listing & live sync filtered strictly by Owner / Administrator / Manage Guild permissions
- [x] Implement RBAC (`requireRole('ADMIN')`) and strict guild tenant isolation middleware (`requireGuildAccess`)
- [x] Build Login, Register, and protected Account & Connected Servers UI in `@cardoso/web`
- [x] Add full auth integration & UI tests and update `DEVELOPMENT_STATUS.md`

## Phase 3 — Central Bot Engine
- [x] Set up PostgreSQL + Prisma ORM with full 16-table multi-tenant schema & lightweight Docker Compose (`256m` RAM limit)
- [x] Create `@cardoso/database` with `PrismaBotConfigStore`, `FileBotConfigStore`, secret-redacting structured logger, and `BackgroundJobScheduler`
- [x] Wire `PrismaAuthStore` & PostgreSQL support inquiry persistence into `@cardoso/api` with transparent fallback when PostgreSQL is stopped
- [x] Create `apps/bot` (`@cardoso/bot`) using `discord.js` v14 with `ModularBotRegistry` for all 10 bots, `/cardoso` core commands, and REST slash-command deployer
- [x] Implement tenant-isolated per-server bot enable/disable & config API (`/api/servers/:guildId/bots`) + live UI panel (`Configure Bots` & `Invite Bot to Server`)
- [x] Run `prisma validate`, `prisma generate`, 5-workspace build/typecheck, 28/28 tests, and update `DEVELOPMENT_STATUS.md`

## Phase 4 — Core Bots & Free-First Central AI Engine
- [x] Build provider-based Central AI Engine (`@cardoso/ai`) with 1 official Gemini free-tier key + optional 1 Groq/OpenAI-compatible key + automatic Local Ollama fallback
- [x] Verify Somali (including slang), English, and Arabic language detection, prompt-injection guardrails, per-user rate limits, and opt-in conversation memory
- [x] Implement tenant-isolated `FileFeatureDataStore` in `@cardoso/database` for moderation logs, tickets, welcome, gaming XP, and automation workflows
- [x] Implement all 7 Core Modular Bots (`CARDOSO AI`, `TRANSLATOR`, `MODERATOR`, `WELCOME`, `TICKETS`, `GAMING`, `AUTOMATION`) in `@cardoso/bot`
- [x] Wire `/api/ai/status`, `/api/ai/chat`, `/api/ai/translate`, `/api/servers/:guildId/activity` and live `AiEnginePlayground` UI on `/account`
- [x] Verify 6-workspace build/typecheck, 38/38 automated tests, live API smoke test, and update `DEVELOPMENT_STATUS.md`

## Phase 5 — Voice AI & Authorized Music
- [x] Create independent `apps/voice` (`@cardoso/voice`) workspace optimized for 8GB RAM laptops (`npm run dev:voice`)
- [x] Implement single-speaker Voice AI MVP (`@discordjs/voice` -> PCM/WAV -> Whisper.cpp -> Central AI -> Piper TTS / Windows SAPI fallback -> Playback)
- [x] Enforce mandatory visible consent notices, explicit `/voice listen`, instant `/voice mute`, `/voice stop`, `/voice leave`, and zero default audio storage
- [x] Implement CARDOSO MUSIC with strict copyright-compliant `validateAuthorizedAudioSource()`, queue controls, and Voice AI coexistence guard
- [x] Expose `/api/voice/status` diagnostics API and `VoiceStatusCard` on `/account`
- [x] Verify 7-workspace build, 43/43 tests, live voice worker diagnostics, and update `DEVELOPMENT_STATUS.md`

## Phase 6 — Customer Dashboard & Analytics
- [x] Build Bot #10 (`CARDOSO ANALYTICS`) with `/analytics overview` & `/analytics moderation` plus privacy-conscious command usage tracking
- [x] Build tenant-isolated Customer Dashboard API routes (`/api/dashboard/overview`, analytics, AI settings, filterable moderation logs & controlled log purge)
- [x] Build authenticated, multi-server Customer Dashboard UI (`/dashboard`) with 5 real tabs (Analytics, 10 Bot Modules, AI Settings, Moderation & Tickets, XP/Workflows/Voice)
- [x] Verify 7-workspace build/typecheck, 47/47 automated tests (including cross-tenant `403` checks), live API smoke test, and update `DEVELOPMENT_STATUS.md`

## Phase 7 — Admin Dashboard
- [x] Enforce strict RBAC separating `ADMIN` roles from standard customers (`USER` unconditionally gets `403`) + `ADMIN_EMAILS` operator bootstrap
- [x] Build Admin Control Center API (`/api/admin/overview`, `/users`, role management, session revocation, `/servers`, `/system`, `/logs`)
- [x] Build dedicated Admin Dashboard UI (`/admin`) with 5 live tabs and strict client+server access guard
- [x] Verify 7-workspace build/typecheck, 51/51 automated tests, live API smoke test, and update `DEVELOPMENT_STATUS.md`

## Phase 8 — Testing & Production Deployment (Complete — v1.0.0)
- [x] Full end-to-end verification (`52/52` tests), automated security audit (`scripts/security-audit.mjs`, `12/12` checks), and live `NODE_ENV=production` SPA+API smoke test
- [x] Create multi-stage non-root Dockerfiles (`Dockerfile`, `docker/Dockerfile.bot`, `docker/Dockerfile.voice`), `docker-compose.yml`, `docker/nginx.conf`, `.dockerignore`, and `render.yaml` Render.com Blueprint
- [x] Complete production deployment and operations documentation (`docs/DEPLOYMENT.md`) and release `v1.0.0`
