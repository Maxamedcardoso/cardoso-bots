# CARDOSO BOTS — Engineering TODO Backlog

## Phase 1 — Foundation
- [x] Inspect workspace and Windows development environment
- [x] Initialize Git repository (`main`) and npm workspaces monorepo
- [x] Create `@cardoso/shared` with modular bot specs & phase manifests
- [x] Create `@cardoso/api` Express TypeScript foundation with security middleware & real support endpoint
- [x] Build `@cardoso/web` responsive futuristic UI with EN/SO/AR switcher, Marketplace, Bot Detail pages, Docs, About, Contact, and Auth Gateway
- [x] Write `README.md`, `ARCHITECTURE.md`, `DEVELOPMENT_STATUS.md`, `TODO.md`, `.env.example`, and `docs/`

## Phase 2 — Authentication
- [x] Design swappable `AuthStore` repository interface + atomic `FileAuthStore` & `PrismaAuthStore`
- [x] Implement Discord OAuth2 authorization & callback flow with single-use CSRF state validation and AES-256-GCM token encryption
- [x] Implement user registration/login with memory-hard `scrypt` password hashing
- [x] Implement SHA-256 hashed HttpOnly session management, active session listing, and logout / logout-all revocation
- [x] Implement connected Discord server listing & live sync filtered strictly by Owner / Administrator / Manage Guild permissions
- [x] Implement RBAC (`requireRole('ADMIN')`) and strict guild tenant isolation middleware (`requireGuildAccess`)

## Phase 3 — Central Bot Engine
- [x] Set up PostgreSQL + Prisma ORM with multi-tenant schema & lightweight Docker Compose (`256m` RAM limit)
- [x] Create `@cardoso/database` with `PrismaBotConfigStore`, `FileBotConfigStore`, secret-redacting structured logger, and `BackgroundJobScheduler`
- [x] Create `apps/bot` (`@cardoso/bot`) using `discord.js` v14 with `ModularBotRegistry` for all 11 bots, `/cardoso` core commands, and REST slash-command deployer
- [x] Implement tenant-isolated per-server bot enable/disable & config API (`/api/servers/:guildId/bots`) + live UI panel

## Phase 4 — Core Bots & Free-First Central AI Engine
- [x] Build provider-based Central AI Engine (`@cardoso/ai`) with Google AI Studio Gemini free-tier (`AIza...` & `AQ...`) + Groq/OpenAI-compatible + Local Ollama fallback
- [x] Verify Somali (including slang), English, and Arabic language detection, prompt-injection guardrails, per-user rate limits, and opt-in conversation memory
- [x] Implement core modular bots (`CARDOSO AI`, `TRANSLATOR`, `MODERATOR`, `WELCOME`, `TICKETS`, `GAMING`, `AUTOMATION`) in `@cardoso/bot`

## Phase 5 — Voice AI, Authorized Music & CARDOSO QURAN
- [x] Create independent `apps/voice` (`@cardoso/voice`) workspace optimized for 8GB RAM laptops
- [x] Implement single-speaker Voice AI MVP with DAVE E2EE, visible consent notices, instant mute/stop/leave, and zero default audio storage
- [x] Implement **CARDOSO MUSIC** (copyright-compliant audio streams & previews) and **CARDOSO QURAN** (Bot #11: 114 Surahs, 8 Sheikhs, 24/7 live Qur'an radios)

## Phase 6 — Customer Dashboard & CARDOSO ANALYTICS
- [x] Build **CARDOSO ANALYTICS** with `/analytics overview` & `/analytics moderation`
- [x] Build tenant-isolated Customer Dashboard API & `/dashboard` UI (Analytics, Bot Modules, AI Settings, Media Studio, Tickets Studio, Moderation Logs)

## Phase 7 — Admin Dashboard & Server Fleet Control
- [x] Enforce strict `ADMIN` RBAC (`401`/`403` isolation) + `ADMIN_EMAILS` operator bootstrap
- [x] Build Admin Fleet Control tracking every server + owner + join date, per-server 11-bot toggles, Suspend / Re-open enforcement across Bot & API, Leave Server, and `ADMIN_ALERT_CHANNEL_ID`

## Phase 8 — Production Deployment & Always-Free Operations
- [x] Render.com Blueprint (`render.yaml`), multi-stage non-root Dockerfiles, `docker-compose.yml`, Nginx TLS proxy, and `docs/DEPLOYMENT.md`
- [x] Portable KataBump bot packaging (`npm run pack:bot`) with automatic Linux Prisma Client generation and 5-minute Render `/api/health` keep-alive job

## CARDOSO TICKETS — Ultimate Master Build (v2.0)
- [x] **Phase 1 (Bug Fixes & Hardening):** Fix literal `{ticketId}`/placeholder leaks, per-user duplicate creation lock, real DB ID before channel creation, live control-embed updates, Discord `<t:UNIX>` timestamps, staff-only transcript access, attachment URL capture, and remove deprecated `ephemeral: true` warnings
- [x] **Phase 2 (Premium Futuristic UI & Department Forms):** Electric Purple (`#7c3aed`) + Neon Cyan (`#06b6d4`) identity; 4 flagship default departments (`🎫 Caawinaad`, `🚨 Report Player`, `🛡️ Report Leader`, `⚠️ Report Admin`) with department-specific Discord Modals (all labels `<= 45` chars) and confidential high-staff role isolation
- [x] **Phase 3 (Advanced Staff Workflows & Transcripts):** `OPEN` / `CLAIMED` / `PENDING` / `CLOSED` lifecycle; Claim, Unclaim, Assign Staff, Transfer Department, Status, Priority, Staff-Only Private Notes, Activity Audit Log, Add/Remove Member, Close, Reopen, Delete Channel, dark-mode HTML Transcripts, `/ticket check`, and `/ticket test`
- [x] **Phase 4 (Smart Automation, FAQ, Opt-in AI & Multilingual):** EN / SO / AR full localization, sequential `#0001` numbering, configurable open limits, 15-minute inactivity reminder & auto-close background job, instant FAQ auto-responder, and consent-gated optional AI Assist (never runs on private reports)
- [x] **Phase 5 (Real Analytics, Multi-Panels & Custom Departments):** Real PostgreSQL analytics (Open, Claimed, Pending, Closed, Avg 1st Response, Avg Resolution, By Department, Staff Leaderboard, Ratings), accent colors, channel naming pattern, custom departments, and multiple ticket panels per server
- [x] **Phase 6 (Web Dashboard Studio, Docs, Tests & Deployment):** Futuristic **CARDOSO TICKETS Studio** in `/dashboard`, full automated test coverage, security audit, and KataBump worker package

## Optional Future Enhancements (Post-v2.0)
- [ ] Direct Discord panel publish button from Web Dashboard via Bot REST bridge (currently published in 1 command via `/ticket panel`)
- [ ] Scheduled CSV/JSON export of monthly server ticket analytics
- [ ] Custom per-department Discord webhook notifications for external ops channels
