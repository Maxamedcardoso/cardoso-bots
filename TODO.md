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

## Phase 3 — Central Bot Engine (Next)
- [ ] Set up PostgreSQL + Prisma ORM with full multi-tenant schema & migrations
- [ ] Create `apps/bot` using `discord.js` with modular bot registry and slash-command loader
- [ ] Implement per-server bot enable/disable and configuration persistence
- [ ] Implement structured logging and background job scheduler
- [ ] Migrate Phase 1 support inquiries storage from JSONL to PostgreSQL

## Phase 4 — Core Bots & Free-First Central AI Engine
- [ ] Build provider-based Central AI Engine (free-tier online adapter + local Ollama fallback)
- [ ] Test Somali, English, and Arabic conversational quality & prompt-injection guardrails
- [ ] Implement CARDOSO AI & CARDOSO TRANSLATOR modules
- [ ] Implement CARDOSO MODERATOR, CARDOSO WELCOME, CARDOSO TICKETS, CARDOSO GAMING, and CARDOSO AUTOMATION

## Phase 5 — Voice AI & Authorized Music
- [ ] Create independent `apps/voice` worker optimized for 8GB RAM laptops
- [ ] Implement single-speaker Voice AI MVP (`@discordjs/voice` -> Whisper.cpp -> Central AI -> Piper TTS -> Playback)
- [ ] Enforce mandatory visible consent notices, mute/stop controls, and zero default audio storage
- [ ] Implement CARDOSO MUSIC with copyright-compliant authorized playback sources

## Phase 6 — Customer Dashboard & Analytics
- [ ] Build authenticated, tenant-isolated Customer Dashboard in `apps/web`
- [ ] Connect server management, bot installation toggles, settings editors, AI provider/personality controls
- [ ] Implement CARDOSO ANALYTICS and moderation log viewer

## Phase 7 — Admin Dashboard
- [ ] Enforce strict RBAC separating Admin roles from standard customers
- [ ] Build Admin Dashboard (user management, server & bot monitoring, AI provider config, system health, error & security logs)

## Phase 8 — Testing & Production Deployment
- [ ] Full end-to-end verification and security hardening review
- [ ] Create Dockerfiles, `docker-compose.yml`, and Nginx TLS configuration
- [ ] Complete production deployment and operations documentation
