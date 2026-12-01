# CARDOSO BOTS — System Architecture

## 1. Architectural Vision

CARDOSO BOTS is built as a **modular npm workspaces monorepo** engineered to:
1. Run comfortably on a **Windows laptop with 8GB RAM** during local development.
2. Enforce a **Free-First** open-source foundation with transparent limits and zero silent switches to paid APIs.
3. Isolate resource-intensive workloads (Ollama local inference, Whisper.cpp + Piper Voice AI) into independently startable services.
4. Guarantee **strict tenant isolation**, **RBAC**, and **privacy-by-design** as features expand across Phases 1–8.

---

## 2. Repository Structure

```text
cardoso-bots/
├── .env.example                  # Safe environment variable template (zero secrets)
├── .gitignore                    # Ignores node_modules, .env, dist, runtime data
├── package.json                  # Root workspaces & orchestration scripts
├── tsconfig.base.json            # Shared strict TypeScript compiler rules
├── README.md                     # Overview & exact Windows setup commands
├── ARCHITECTURE.md               # This technical architecture blueprint
├── DEVELOPMENT_STATUS.md         # Phase-by-phase completion & verification log
├── TODO.md                       # Engineering backlog across Phases 1–8
├── docs/                         # Initial user & operator guides
│   ├── GETTING_STARTED.md
│   ├── FREE_FIRST_GUIDE.md
│   └── SECURITY_AND_PRIVACY.md
├── packages/
│   └── shared/                   # [@cardoso/shared] Canonical 10-bot catalog, types & roadmap
└── apps/
    ├── api/                      # [@cardoso/api] Express + TypeScript REST API
    │   ├── src/routes/           # health, bots, platform, support
    │   └── src/storage/          # Phase 1 local JSONL persistence (migrates to PostgreSQL Phase 3)
    ├── web/                      # [@cardoso/web] React + Vite + Tailwind + Router + EN/SO/AR i18n
    │   ├── src/components/       # Reusable UI primitives
    │   ├── src/pages/            # Home, Marketplace, BotDetail, About, Docs, Contact, AuthPreview
    │   └── src/i18n/             # English, Somali, and Arabic (RTL) localization
    ├── bot/                      # [Planned Phase 3–4] Discord.js modular central bot runtime
    └── voice/                    # [Planned Phase 5] Independent Voice AI worker
```

*(Future directories added in their respective phases: `prisma/` in Phase 3, `infra/docker/` & `infra/nginx/` in Phase 8.)*

---

## 3. Central AI Engine Architecture (Phase 4)

A single provider-based **Central AI Engine** will power both **CARDOSO AI**, **CARDOSO VOICE AI**, and **CARDOSO TRANSLATOR**:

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
   ├── Primary: Configurable Online Free-Tier Provider Adapter
   └── Fallback: Local Ollama Adapter (3B quantized model for 8GB RAM)
        │
        ▼
[Opt-In User-Controlled Context Store] -> Response Returned
```

**Strict Rules:**
- Provider adapters implement one clean TypeScript interface so providers can be swapped without rewriting application code.
- Never silently switch to paid APIs.
- API keys remain exclusively in environment variables.
- Dedicated Somali response quality tests run before Phase 4 sign-off.

---

## 4. Voice AI Pipeline Architecture (Phase 5)

```text
Authorized Discord Voice Channel (Visible Consent Notice)
  -> Audio Capture (@discordjs/voice, transient RAM buffer only)
  -> Speech-to-Text (Whisper.cpp base/small quantized model)
  -> Central AI Engine (Hosted Free Tier / Ollama Fallback)
  -> Text-to-Speech (Piper TTS + FFmpeg)
  -> Discord Voice Playback (with instant /voice stop, mute, leave)
```

- **MVP First:** Single-speaker stable pipeline before adding multi-speaker interruption handling.
- **Privacy:** Zero secret recording; audio is not stored on disk by default.
- **Hardware Safety:** Runs in an isolated worker (`apps/voice`) so 8GB RAM laptops only allocate memory when testing Voice AI.

---

## 5. Planned PostgreSQL + Prisma Data Model (Phase 3+)

Core normalized entities planned for Phase 3:
- `User`, `DiscordAccount`, `Session`, `AdminRole`
- `Guild` (Connected Discord Servers), `BotInstallation`, `BotConfiguration`
- `AiProviderConfig`, `ConversationSession`, `UsageRecord`
- `ModerationLog`, `SupportTicket`, `TicketTranscript`, `AnalyticsSnapshot`, `SupportInquiry`

**Tenant Isolation Invariant:** Every customer-scoped query enforces `guildId` + verified Discord user `Manage Guild` permission ownership so one customer can never read or mutate another customer's settings or logs.

---

## 6. Security Baseline (Active in Phases 1 & 2)

- `helmet` security headers & `x-powered-by` disabled
- Strict origin allow-list via `cors` with `credentials: true`
- Request body size cap (`64kb`)
- Global API and stricter auth/support rate limiting (`express-rate-limit`)
- Strict `zod` schema validation on all query parameters and request payloads
- Memory-hard `crypto.scrypt` password hashing + constant-time `timingSafeEqual` verification
- Opaque `HttpOnly`, `SameSite=Lax` session cookies stored solely as SHA-256 hashes
- Single-use CSRF `state` tokens for Discord OAuth2 + **AES-256-GCM** encrypted OAuth token storage
- BigInt Discord permission evaluation (`Owner` / `ADMINISTRATOR` / `MANAGE_GUILD`) and strict cross-tenant `403` isolation
- Role-based access control middleware (`requireRole('ADMIN')`) guarding privileged routes
- Zero hardcoded tokens, secrets, or credentials
