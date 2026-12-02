# CARDOSO BOTS

**Intelligence That Brings Communities Together.**

CARDOSO BOTS is a premium, futuristic, global Discord Bot Ecosystem designed so server owners can discover, install, configure, and manage **10 independent, modular Discord bots** from one central platform — prioritizing free and open-source technologies first.

---

## Current Build Phase

- **Release:** **v1.0.0 — Production Ready** *(All 8 / 8 Phases Complete & Verified — 52/52 Tests + 12/12 Security Audit)*
- **Deployment:** Ready for **Render.com** (`render.yaml` Blueprint) and self-hosted **Docker Compose + Nginx TLS** (`docker-compose.yml`).
- See [DEVELOPMENT_STATUS.md](./DEVELOPMENT_STATUS.md) for verified progress and [docs/DEPLOYMENT.md](./docs/DEPLOYMENT.md) for deployment steps.

---

## The 10 Modular Bots in the Ecosystem

| # | Bot Module | Category | Primary Purpose | Target Runtime Phase |
|---|---|---|---|---|
| 1 | **CARDOSO AI** | AI & Voice | Multilingual AI chat (Somali, English, Arabic+), personalities, opt-in memory, hosted + Ollama fallback | Phase 4 |
| 2 | **CARDOSO VOICE AI** | AI & Voice | Consent-first voice pipeline (Whisper.cpp -> Central AI -> Piper TTS), zero default recording storage | Phase 5 |
| 3 | **CARDOSO MODERATOR** | Moderation & Safety | Anti-spam, anti-raid, anti-phishing, warnings, timeouts, kicks, bans, audit logs | Phase 4 |
| 4 | **CARDOSO TICKETS** | Community & Support | Private support tickets, departments, staff assignment, transcripts, feedback | Phase 4 |
| 5 | **CARDOSO WELCOME** | Community & Support | Welcome/goodbye messages, member verification, auto-roles, onboarding | Phase 4 |
| 6 | **CARDOSO TRANSLATOR** | AI & Voice | Auto language detection & translation focused on Somali, English, and Arabic | Phase 4 |
| 7 | **CARDOSO GAMING** | Engagement | Cooldown-protected XP, levels, leaderboards, rewards, achievements, challenges | Phase 4 |
| 8 | **CARDOSO MUSIC** | Engagement | Queue controls & authorized, copyright-compliant voice audio playback | Phase 5 |
| 9 | **CARDOSO AUTOMATION** | Utility & Data | Scheduled announcements, role automation, event triggers, workflows | Phase 4 |
| 10 | **CARDOSO ANALYTICS** | Utility & Data | Privacy-conscious server growth, engagement metrics, moderation reports | Phase 6 |

---

## Windows Quick Start (8GB RAM Friendly)

### Prerequisites
- **Node.js** `>= 20` (tested on `v22.17.0`)
- **npm** `>= 10` (bundled with Node.js)
- **Git**

### Exact Windows PowerShell Commands

```powershell
# 1. Copy the safe environment template
Copy-Item .env.example .env

# 2. Install dependencies across workspaces
npm install

# 3. Build shared types, API, and web frontend
npm run build

# 4. Run full type-checking and automated tests
npm run typecheck
npm test

# 5. Start Phase 1 API (http://127.0.0.1:4000) and Website (http://127.0.0.1:5173)
npm run dev
```

### Independent Low-RAM Startup (Optional)

```powershell
# Start API only
npm run dev:api

# Start Website only
npm run dev:web
```

---

## Project Documentation

- [ARCHITECTURE.md](./ARCHITECTURE.md) — Full 8-phase technical architecture, AI engine, Voice pipeline, DB & security model
- [DEVELOPMENT_STATUS.md](./DEVELOPMENT_STATUS.md) — Live phase tracker & verified test status
- [TODO.md](./TODO.md) — Structured roadmap checklist across Phases 1–8
- [docs/GETTING_STARTED.md](./docs/GETTING_STARTED.md) — Windows 8GB RAM setup guide
- [docs/DEPLOYMENT.md](./docs/DEPLOYMENT.md) — Render.com Blueprint & Docker Compose + Nginx TLS deployment guide
- [docs/FREE_FIRST_GUIDE.md](./docs/FREE_FIRST_GUIDE.md) — Free software, free tiers, honest limits, and optional paid paths
- [docs/SECURITY_AND_PRIVACY.md](./docs/SECURITY_AND_PRIVACY.md) — Security baseline, tenant isolation, and Voice consent policy
