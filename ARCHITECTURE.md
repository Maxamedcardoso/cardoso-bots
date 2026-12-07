# CARDOSO BOTS — System Architecture

## 1. Architectural Vision

CARDOSO BOTS is built as a **modular npm workspaces monorepo** engineered to:
1. Run comfortably on a **Windows laptop with 8GB RAM** during local development and on lightweight free cloud tiers (**Render.com + KataBump + Neon/Supabase PostgreSQL**).
2. Enforce a **Free-First** open-source foundation with transparent limits and zero silent switches to paid APIs.
3. Isolate resource-intensive workloads (Ollama local inference, Whisper.cpp + Piper Voice AI) into independently startable services.
4. Guarantee **strict tenant isolation**, **RBAC**, and **privacy-by-design** across all **11 modular Discord bots**, Customer Dashboard, Admin Fleet Control, and **CARDOSO TICKETS**.

---

## 2. Repository Structure

```text
cardoso-bots/
├── .env.example                  # Safe environment variable template (zero secrets)
├── .gitignore                    # Ignores node_modules, .env, dist, runtime data
├── package.json                  # Root workspaces & orchestration scripts
├── render.yaml                   # Render.com Blueprint (Web + API production deployment)
├── Dockerfile                    # Multi-stage non-root Web + API production container
├── docker-compose.yml            # Self-hosted PostgreSQL + API/Web + Bot + TLS Nginx stack
├── scripts/
│   ├── security-audit.mjs        # 12 automated security, secret-scan & RBAC checks
│   └── pack-bot-panel.mjs        # Builds portable KataBump worker tarball (dist-panel/)
├── packages/
│   ├── shared/                   # [@cardoso/shared] Canonical 11-bot catalog, types & roadmap
│   ├── database/                 # [@cardoso/database] Prisma ORM + File fallback stores, logger, scheduler
│   └── ai/                       # [@cardoso/ai] Free-First Central AI Engine (Gemini/Groq/Ollama)
└── apps/
    ├── api/                      # [@cardoso/api] Express + TypeScript REST API + SPA host
    ├── web/                      # [@cardoso/web] React + Vite + Tailwind + EN/SO/AR i18n
    ├── bot/                      # [@cardoso/bot] Discord.js v14 Central Bot Engine (11 modules)
    └── voice/                    # [@cardoso/voice] Independent Voice AI & Audio worker
```

---

## 3. Central AI Engine Architecture

A single provider-based **Central AI Engine** (`@cardoso/ai`) powers **CARDOSO AI**, **CARDOSO VOICE AI**, **CARDOSO TRANSLATOR**, and optional opt-in **CARDOSO TICKETS AI Assist**:

```text
Discord Text / Voice Input
        │
        ▼
[Input Guard & Prompt-Injection Filter + Rate Limiter]
        │
        ▼
[Language Detector (Somali / English / Arabic / Global)]
        │
        ▼
[AI Provider Router]
   ├── Primary: Google AI Studio / Gemini Free-Tier Adapter (AIza... & AQ... keys)
   ├── Secondary: Groq / OpenAI-Compatible Free-Tier Adapter
   └── Fallback: Local Ollama Adapter (3B quantized model for 8GB RAM)
        │
        ▼
[Opt-In User-Controlled Context Store] -> Response Returned
```

**Strict Rules:**
- Provider adapters implement one clean TypeScript interface so providers can be swapped without rewriting application code.
- Never silently switch to paid APIs.
- API keys remain exclusively in environment variables.
- Private report tickets (`Report Player`, `Report Leader`, `Report Admin`) are **strictly blocked** from ever being sent to AI providers.
- **Batuulo Somali Dark Romantic Character Engine** (`packages/ai/src/batuulo.ts`, `somaliNlu.ts`, `batuuloMetrics.ts`) runs on top of the Central AI Engine with Somali/English/mixed NLU, a pre-generation Conversation Context Engine, 8-gate grammar & repetition auditing, strict `guildId:userId` isolated memory, and `/ai quality` + `/ai feedback` telemetry (see `docs/BATUULO_ENGINE.md`).

---

## 4. CARDOSO TICKETS Architecture (Flagship Support Product)

**Brand:** `CARDOSO TICKETS` · **Company:** `CARDOSO BOTS` · **Tagline:** *Support Made Simple. Communities Made Stronger.*

```text
Discord Support Panel (Dropdown / Buttons, Multi-Panel, EN / SO / AR)
        │
        ▼
[Department-Specific Native Discord Modal]
   ├── 🎫 Caawinaad     (Subject, Description, Optional Evidence, Priority)
   ├── 🚨 Report Player (Reported Player, Reason, Detailed Explanation, Evidence)
   ├── 🛡️ Report Leader (Confidential High-Staff Role Isolation)
   └── ⚠️ Report Admin  (Confidential High-Staff Role Isolation)
        │
        ▼
[Per-User Duplicate Lock + Max-Open Guard + Real DB Record FIRST]
        │  (Sequential #0001 numbering + unique ID TKT-0001XXXX)
        ▼
[Private Discord Channel + Live Synced Control Embed + Action Rows]
   ├── Claim / Unclaim / Assign / Transfer Department
   ├── Status Lifecycle: OPEN · CLAIMED · PENDING · CLOSED
   ├── Staff-Only Private Notes (NEVER visible to ticket creator)
   ├── Activity Audit Log + Real First-Response & Resolution Timestamps
   ├── Instant FAQ Auto-Matcher + 15-min Inactivity Reminder / Auto-Close Job
   ├── Optional Consent-Gated Staff AI Assist (General tickets only)
   └── Staff-Only Dark-Mode HTML Transcript Export (with clickable attachments)
        │
        ▼
[Shared PostgreSQL + Prisma ORM <-> Live Web Dashboard Tickets Studio (/dashboard)]
```

**Reliability & Safety Invariants:**
- **Zero-Downtime Schema Compatibility:** `PrismaBotConfigStore` automatically ensures additive `SupportTicket` columns and `PENDING` enum value exist on boot via idempotent `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` / `ALTER TYPE ... ADD VALUE IF NOT EXISTS`.
- **Real Errors Surface Honestly:** Channel creation or permission issues return actionable errors (`/ticket check`) rather than faking success.
- **Role-Based Access Protection:** Staff-only notes, staff controls, and transcript downloads validate staff/high-staff/ManageGuild permissions; confidential Leader/Admin reports restrict channel access to `highStaffRoleId` + Administrators + ticket creator.
- **No Unresolved Placeholders:** `formatTicketWelcome` resolves `{user}`, `{creator}`, `{member}`, `{department}`, `{dept}`, `{ticketId}`, `{ticket_id}`, `{ticket}`, `{id}`, `{num}`, `{number}`, `{ticketNumber}`, `{server}`, and `{guild}` cleanly before posting.

---

## 5. Voice AI & Authorized Music Pipeline

```text
Authorized Discord Voice Channel (Visible Consent Notice + DAVE E2EE)
  -> Audio Capture (@discordjs/voice, transient RAM buffer only)
  -> Speech-to-Text (Groq Whisper / Whisper.cpp)
  -> Central AI Engine (Hosted Free Tier / Ollama Fallback)
  -> Text-to-Speech (Neural / Piper TTS / FFmpeg)
  -> Discord Voice Playback (with instant /voice stop, mute, leave)
```

- **Privacy:** Zero secret recording; audio is not stored on disk by default.
- **Authorized Audio:** **CARDOSO MUSIC** and **CARDOSO QURAN** stream strictly from legal, authorized public audio sources (114 Surahs across 8 reciters, 24/7 radio presets, iTunes/Deezer official previews & Audius).

---

## 6. PostgreSQL + Prisma Data Model & Deployment Topology

Core normalized multi-tenant entities in `packages/database/prisma/schema.prisma`:
- `User`, `DiscordAccount`, `Session`
- `Guild` (with owner tracking, `joinedAt`, `suspended`, `suspendedReason`), `GuildBotConfig`
- `SupportTicket` (sequential `ticketNumber`, `controlMessageId`, `departmentId`, `formType`, `reportedTarget`, `reportReason`, `evidenceUrl`, `staffNotes`, `activityLog`, `transcript`, `firstResponseAt`, `lastActivityAt`, `inactivityRemindedAt`, `feedbackRating`)
- `ModerationLog`, `GamingProfile`, `ScheduledWorkflow`, `CommandUsage`, `AuditEvent`, `SupportInquiry`

**Production Topology:**
- **Web + API:** Deployed on **Render.com** (`https://cardoso-bots-web.onrender.com/`) serving the compiled React SPA + Express API.
- **Discord Bot Worker:** Deployed on **KataBump** (`dist-panel/cardoso-bot-katabump.tar.gz` generated via `npm run pack:bot`) with a built-in 5-minute `/api/health` keep-alive job and automatic Linux Prisma Client generation.
- **Shared Database:** Both services share one managed PostgreSQL instance (`DATABASE_URL`) so every dashboard edit and Discord interaction syncs live.

---

## 7. Security Baseline

- `helmet` security headers with CSP & `x-powered-by` disabled
- Strict origin allow-list via `cors` with `credentials: true`
- Request body size cap (`64kb`) & global/route-specific rate limiting (`express-rate-limit`)
- Strict `zod` schema validation on all query parameters and request payloads
- Memory-hard `crypto.scrypt` password hashing + constant-time `timingSafeEqual` verification
- Opaque `HttpOnly`, `SameSite=Lax` session cookies stored solely as SHA-256 hashes
- Single-use CSRF `state` tokens for Discord OAuth2 + **AES-256-GCM** encrypted OAuth token storage
- BigInt Discord permission evaluation (`Owner` / `ADMINISTRATOR` / `MANAGE_GUILD`) and strict cross-tenant `403` isolation
- Role-based access control middleware (`requireRole('ADMIN')`) guarding `/api/admin/*` fleet controls
- Automated `npm run audit:security` (`scripts/security-audit.mjs`) verifying 12 security & zero-secret checks
