# CARDOSO BOTS — Development Status

**Last Updated:** 2026-12-01  
**Current Phase:** Phase 2 — Authentication  
**Overall Progress:** 2 / 8 Phases Complete

---

## Phase Summary Matrix

| Phase | Name | Status | Verification Notes |
|---|---|---|---|
| **Phase 1** | Foundation (Monorepo, Git, Website, Marketplace, Docs, Base API) | **Completed & Verified** | Verified build, typecheck, 13/13 tests, and live API smoke test |
| **Phase 2** | Authentication (Discord OAuth2, User Accounts, Sessions, Permissions) | **Completed & Verified** | Verified build, typecheck, 18/18 tests (incl. Discord OAuth2, RBAC, tenant isolation), and live HTTP auth smoke test |
| **Phase 3** | Central Bot Engine (Discord.js, PostgreSQL, Prisma, Modular Registry) | **Next (Awaiting Approval)** | Do not start until Phase 2 is reviewed & approved |
| **Phase 4** | Core Bots & Free-First Central AI Engine | Planned | — |
| **Phase 5** | Voice AI Pipeline & Authorized Music | Planned | — |
| **Phase 6** | Customer Dashboard & Analytics | Planned | — |
| **Phase 7** | Admin Dashboard & RBAC Monitoring | Planned | — |
| **Phase 8** | Full Testing, Security Audit & Docker/Nginx Deployment | Planned | — |

---

## Phase 2 Deliverables Completed

1. **Secure User Accounts & Password Hashing (`apps/api/src/auth/password.ts`)**
   - `POST /api/auth/register` & `POST /api/auth/login` with strict Zod validation and rate limiting.
   - Memory-hard `crypto.scrypt` (`N=16384, r=8, p=1`) with random 16-byte salt and constant-time `crypto.timingSafeEqual` verification.
   - Uniform `401` login responses to prevent account enumeration.
2. **Secure Session Management & RBAC (`apps/api/src/auth/crypto.ts`, `middleware.ts`)**
   - `HttpOnly`, `SameSite=Lax` (`Secure` in production) opaque session cookies (`cardoso_session`).
   - Session tokens are stored ONLY as SHA-256 hashes (raw cookie tokens are never persisted).
   - `GET /api/auth/me`, `GET /api/auth/sessions`, `POST /api/auth/logout`, `POST /api/auth/logout-all`.
   - `requireAuth`, `requireRole('ADMIN')`, and `requireGuildAccess` middleware active and tested (`GET /api/auth/admin-check` returns `403` for regular `USER` accounts).
3. **Real Discord OAuth2 & Encrypted Token Storage (`apps/api/src/auth/discordClient.ts`, `routes/auth.ts`)**
   - `GET /api/auth/discord` generates a single-use cryptographic CSRF `state` token (10-minute TTL) and redirects to `https://discord.com/oauth2/authorize` (honestly returns `503` with setup guidance when credentials are unset in `.env`).
   - `GET /api/auth/discord/callback` validates and consumes single-use `state`, exchanges `code` for tokens, fetches Discord user + guilds, encrypts Discord access/refresh tokens at rest with **AES-256-GCM**, and links/creates the account cleanly.
   - `POST /api/auth/discord/disconnect` removes the Discord link and clears cached guild records.
4. **Connected Discord Servers & Strict Tenant Isolation (`apps/api/src/auth/permissions.ts`, `routes/servers.ts`)**
   - BigInt 64-bit Discord permission evaluation (`Owner`, `ADMINISTRATOR` `0x8`, `MANAGE_GUILD` `0x20`). Ordinary read-only member servers are excluded.
   - `GET /api/servers`, `POST /api/servers/sync` (with automatic token refresh), and `GET /api/servers/:guildId` enforcing strict per-user tenant isolation (`403` cross-tenant denial verified).
5. **Atomic Swappable AuthStore (`apps/api/src/auth/store.ts`)**
   - `FileAuthStore` implements the `AuthStore` repository interface with serialized atomic file writes so Phase 3 can drop in `PrismaAuthStore` (PostgreSQL) without rewriting auth routes or security logic.
6. **Frontend Auth & Connected Servers Experience (`apps/web`)**
   - `AuthContext` wired to live `/api/auth/me` with `credentials: 'include'`.
   - `/login` & `/register` pages with real Sign In, Create Account, and real Discord OAuth2 button / transparent `.env` setup guide.
   - Protected `/account` page showing profile details, active session controls (`Sign Out`, `Revoke All Sessions`), Discord link/sync/disconnect controls, and Connected Discord Servers list.
   - Responsive `Navbar` showing real Sign In or signed-in user badge & Sign Out button in EN / SO / AR.

---

## Phase 2 Verification Evidence (2026-12-01)

- `npm run build` — **Passed** (`@cardoso/shared`, `@cardoso/api`, `@cardoso/web` built cleanly; web bundle `92.84 kB` gzip)
- `npm run typecheck` — **Passed** (`0` TypeScript errors across all 3 workspaces)
- `@cardoso/shared` tests (`vitest run`) — **3 / 3 Passed**
- `@cardoso/api` integration tests (`vitest run` + `supertest`) — **9 / 9 Passed** (`app.test.ts` 5/5 + `auth.test.ts` 4/4 verifying scrypt, HttpOnly sessions, RBAC, Discord OAuth2 CSRF state, AES-256-GCM token encryption at rest, BigInt permissions, and cross-tenant isolation)
- `@cardoso/web` UI tests (`vitest run` + React Testing Library) — **6 / 6 Passed**
- Isolated Live HTTP Auth Smoke Test (`node apps/api/dist/index.js` on port `4099`) — **Passed** (`REG=True`, `USER=smoke@cardoso.dev`, `ROLE=USER`, `SERVERS_OK=True`, `AFTER_LOGOUT=False`)
