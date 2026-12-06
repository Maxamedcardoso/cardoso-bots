# CARDOSO BOTS

**Intelligence That Brings Communities Together.**

CARDOSO BOTS is a premium, futuristic, global Discord Bot Ecosystem designed so server owners can discover, install, configure, and manage **11 independent, modular Discord bots** from one central platform — prioritizing free and open-source technologies first.

---

## Current Release

- **Release:** **v2.0.0 — Production Ready (CARDOSO TICKETS Master Build + 11 Modular Bots)**
- **Production Stack:**
  - **Web + API:** **Render.com** (`render.yaml` Blueprint, live SPA + Express API)
  - **Discord Bot Worker:** **KataBump** (`npm run pack:bot` -> `dist-panel/cardoso-bot-katabump.tar.gz`) or Docker (`docker-compose.yml`)
  - **Database:** Shared Managed **PostgreSQL** via **Prisma ORM**
- See [DEVELOPMENT_STATUS.md](./DEVELOPMENT_STATUS.md) for verified test & audit evidence and [docs/DEPLOYMENT.md](./docs/DEPLOYMENT.md) for deployment steps.

---

## The 11 Modular Bots in the Ecosystem

| # | Bot Module | Category | Primary Purpose |
|---|---|---|---|
| 1 | **CARDOSO AI** | AI & Voice | Multilingual AI chat (Somali, English, Arabic+), personalities, opt-in memory, Gemini/Groq + Ollama fallback |
| 2 | **CARDOSO VOICE AI** | AI & Voice | Consent-first voice pipeline (DAVE E2EE, Whisper STT -> Central AI -> TTS), zero default recording storage |
| 3 | **CARDOSO MODERATOR** | Moderation & Safety | Anti-spam, anti-raid, anti-phishing, warnings, timeouts, kicks, bans, audit logs |
| 4 | **CARDOSO TICKETS** | Community & Support | **Flagship Support System** — Futuristic panels, 4 default departments (`Caawinaad`, `Report Player`, `Report Leader`, `Report Admin`), department-specific modals, confidential high-staff routing, `OPEN/CLAIMED/PENDING/CLOSED`, staff-only notes, dark HTML transcripts, FAQ/inactivity automation, EN/SO/AR & live Web Studio |
| 5 | **CARDOSO WELCOME** | Community & Support | Welcome/goodbye messages, member verification, auto-roles, onboarding |
| 6 | **CARDOSO TRANSLATOR** | AI & Voice | Auto language detection & translation focused on Somali, English, and Arabic |
| 7 | **CARDOSO GAMING** | Engagement | Cooldown-protected XP, levels, leaderboards, rewards, achievements, challenges |
| 8 | **CARDOSO MUSIC** | Engagement | Queue controls & authorized, copyright-compliant voice audio playback |
| 9 | **CARDOSO AUTOMATION** | Utility & Data | Scheduled announcements, role automation, event triggers, workflows |
| 10 | **CARDOSO ANALYTICS** | Utility & Data | Privacy-conscious server growth, engagement metrics, moderation reports |
| 11 | **CARDOSO QURAN** | Community & Voice | 114 Surahs across 8 renowned Sheikhs, 24/7 live Qur'an radios & auto-next recitation |

---

## Windows Quick Start (8GB RAM Friendly)

### Prerequisites
- **Node.js** `>= 20` (tested on `v22`)
- **npm** `>= 10` (bundled with Node.js)
- **Git**

### Exact Windows PowerShell Commands

```powershell
# 1. Copy the safe environment template
Copy-Item .env.example .env

# 2. Install dependencies across workspaces
npm install

# 3. Build all 7 workspaces
npm run build

# 4. Run full type-checking, security audit, and automated tests
npm run typecheck
npm run audit:security
npm test

# 5. Start API (http://127.0.0.1:4000) and Website (http://127.0.0.1:5173)
npm run dev

# 6. Register/refresh Discord Slash Commands & pack KataBump worker
npm run bot:deploy
npm run pack:bot
```

---

## Project Documentation

- [ARCHITECTURE.md](./ARCHITECTURE.md) — Technical architecture, CARDOSO TICKETS v2 design, Central AI, Voice AI, DB & security model
- [DEVELOPMENT_STATUS.md](./DEVELOPMENT_STATUS.md) — Live release & verified test/audit tracker
- [TODO.md](./TODO.md) — Structured roadmap checklist
- [docs/GETTING_STARTED.md](./docs/GETTING_STARTED.md) — Windows 8GB RAM setup guide
- [docs/DEPLOYMENT.md](./docs/DEPLOYMENT.md) — Render.com Blueprint, KataBump & Docker Compose + Nginx TLS guide
- [docs/FREE_FIRST_GUIDE.md](./docs/FREE_FIRST_GUIDE.md) — Free software, free tiers, honest limits, and optional paid paths
- [docs/SECURITY_AND_PRIVACY.md](./docs/SECURITY_AND_PRIVACY.md) — Security baseline, tenant isolation, and privacy policies
