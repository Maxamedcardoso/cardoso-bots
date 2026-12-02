# Getting Started on Windows (8GB RAM Optimized)

This guide explains how to run **CARDOSO BOTS (Phase 1)** cleanly on a Windows laptop with **8GB RAM** using VS Code and PowerShell.

## 1. Prerequisites

Verify installed tools in Windows PowerShell:

```powershell
node -v   # Required: v20+ (Verified on v22.17.0)
npm -v    # Required: v10+ (Verified on v10.9.2)
git --version
```

*(PostgreSQL, Docker, Ollama, Whisper.cpp, and Piper are NOT required for Phase 1. They will be introduced cleanly in Phases 3–5 as independent optional services.)*

## 2. Environment Setup

Copy the template environment file (never commit `.env`):

```powershell
Copy-Item .env.example .env
```

Default Phase 1 ports:
- **Express API:** `http://127.0.0.1:4000`
- **React Website (Vite):** `http://127.0.0.1:5173`

## 3. Install, Build & Test

```powershell
npm install
npm run build
npm run typecheck
npm test
```

## 4. Run Locally

Start both API and Website together:

```powershell
npm run dev
```

Or run them separately to minimize RAM usage on 8GB machines:

```powershell
# Terminal 1
npm run dev:api

# Terminal 2
npm run dev:web
```

Open `http://127.0.0.1:5173` in your browser to explore the website, multilingual switcher (`EN / SO / AR`), Bot Marketplace, individual bot pages, documentation, live API-backed support form, and **Phase 2 Authentication** (`/login`, `/register`, `/account`).

## 5. Enabling Live Discord OAuth2 (Optional Local Setup)

Email & password accounts work immediately out of the box. To also enable **Continue with Discord** and live Discord server syncing:

1. Generate a secure session secret in PowerShell and paste it into `.env` as `SESSION_SECRET`:
   ```powershell
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```
2. Open the free [Discord Developer Portal](https://discord.com/developers/applications) -> create an Application -> **OAuth2** -> add this Redirect URI:
   ```text
   http://127.0.0.1:4000/api/auth/discord/callback
   ```
3. Copy your **Client ID** and **Client Secret** into `.env`:
   ```env
   DISCORD_CLIENT_ID=your_client_id
   DISCORD_CLIENT_SECRET=your_client_secret
   DISCORD_REDIRECT_URI=http://127.0.0.1:4000/api/auth/discord/callback
   ```
4. Restart `npm run dev` — the **Continue with Discord** button on `/login` and `/account` activates automatically.

## 6. Starting PostgreSQL + Prisma & the Discord.js Central Bot Engine (Phase 3)

### Option A — Activate Local PostgreSQL (256MB RAM Docker Container)
Make sure Docker Desktop is running, then run in PowerShell:

```powershell
npm run db:up
npm run db:push
```

Restart `npm run dev` — the API and Bot Engine automatically switch from `local-file-fallback` to **`postgresql-prisma`**. To stop PostgreSQL and free RAM later:

```powershell
npm run db:down
```

### Option B — Bring the Discord.js Bot Online (`apps/bot`)
1. Open [Discord Developer Portal](https://discord.com/developers/applications) -> select your CARDOSO BOTS app -> **Bot** -> click **Reset Token** and copy your Bot Token.
2. Add it to your local `.env` file (never commit `.env`):
   ```env
   DISCORD_BOT_TOKEN=your_discord_bot_token
   ```
3. Deploy the slash commands (`/cardoso ping`, `/cardoso status`, `/cardoso modules`, `/cardoso toggle`):
   ```powershell
   npm run bot:deploy
   ```
4. Start the Central Bot Engine independently (or run `npm run dev:all` for API + Web + Bot together):
   ```powershell
   npm run dev:bot
   ```
5. Open `http://127.0.0.1:5173/account` -> click **Configure Bots** on any connected server -> click **Invite Bot to Server**!

## 7. Enabling Free-First Central AI & 7 Core Bots (Phase 4)

All 7 Core Bots (`CARDOSO AI`, `TRANSLATOR`, `MODERATOR`, `WELCOME`, `TICKETS`, `GAMING`, `AUTOMATION`) run free locally:

1. **Option 1 — Official Free-Tier Online AI (Recommended for Somali fluency, 0 credit card):**
   Add 1 official `GEMINI_API_KEY` from [Google AI Studio](https://aistudio.google.com/apikey) (and optionally 1 free `GROQ_API_KEY` from Groq Console) to `.env`:
   ```env
   GEMINI_API_KEY=your_official_single_gemini_key
   GEMINI_MODEL=gemini-2.5-flash
   GROQ_API_KEY=
   ```
2. **Option 2 — 100% Free Offline Local AI Fallback (Ollama on 8GB RAM Windows):**
   Pull a small 3B model once in PowerShell:
   ```powershell
   ollama pull qwen2.5:3b
   ```
   When online free quotas are reached or offline, CARDOSO AI automatically falls back to `http://127.0.0.1:11434` (`qwen2.5:3b`).
3. **Deploy the new Phase 4 Discord Slash Commands** (`/ai`, `/translate`, `/mod`, `/welcome`, `/ticket`, `/rank`, `/leaderboard`, `/challenge`, `/auto`):
   ```powershell
   npm run bot:deploy
   npm run dev:bot
   ```
4. Enable whichever bot modules you want per server via `/cardoso toggle bot:cardoso-ai enabled:true` or from `http://127.0.0.1:5173/account` -> **Configure Bots**!
5. *(Optional)* To enable automatic chat XP, anti-spam/anti-phishing scanning, and auto-welcome on member join, enable **Message Content Intent** and **Server Members Intent** in Discord Developer Portal -> **Bot**, set `DISCORD_ENABLE_PRIVILEGED_INTENTS=true` in `.env`, and restart `npm run dev:bot`.

## 8. Voice AI (Whisper.cpp + Piper TTS) & Authorized Music Setup (Phase 5)

To enable full local Speech-to-Text and Text-to-Speech on Windows (8GB RAM friendly, 100% open source):

1. **Install FFmpeg (Windows PowerShell):**
   ```powershell
   winget install Gyan.FFmpeg
   ```
   *(Restart your terminal after installation so `ffmpeg` is in PATH.)*
2. **Download Whisper.cpp (Windows release) & small `ggml-base.bin` model**, then set in `.env`:
   ```env
   WHISPER_CPP_PATH=C:\tools\whisper\whisper-cli.exe
   WHISPER_MODEL_PATH=C:\tools\whisper\ggml-base.bin
   ```
3. **Download Piper TTS (Windows release) & `.onnx` voice model**, then set in `.env` *(Windows built-in SpeechSynthesizer is also supported automatically as a free local fallback)*:
   ```env
   PIPER_TTS_PATH=C:\tools\piper\piper.exe
   PIPER_VOICE_MODEL_PATH=C:\tools\piper\en_US-lessac-medium.onnx
   ```
4. **Verify local Voice diagnostics independently:**
   ```powershell
   npm run dev:voice
   ```
5. **Deploy `/voice` and `/music` slash commands to Discord & enable them per server:**
   ```powershell
   npm run bot:deploy
   npm run dev:bot
   ```
   In Discord:
   - `/cardoso toggle bot:cardoso-voice-ai enabled:true`
   - `/voice join` → `/voice listen enabled:true` (or `/voice ask prompt:Asc walaal sidee tahay?`) → `/voice stop` → `/voice leave`
   - `/cardoso toggle bot:cardoso-music enabled:true` → `/music play url:https://upload.wikimedia.org/wikipedia/commons/a/a9/Example.ogg`

## 9. Customer Dashboard & CARDOSO ANALYTICS (Phase 6 — All 10/10 Bots Live)

All 10 CARDOSO modular bots (including **Bot #10: CARDOSO ANALYTICS**) can now be managed from one dedicated, tenant-isolated Customer Dashboard:

1. **Deploy the latest Discord slash commands (adds `/analytics`):**
   ```powershell
   npm run bot:deploy
   ```
2. **Start the API + Web Dashboard (and optionally the Bot Engine in a second terminal):**
   ```powershell
   # Terminal 1 (API + Customer Dashboard Web UI)
   npm run dev

   # Terminal 2 (Central Discord Bot Engine)
   npm run dev:bot
   ```
3. **Open the Customer Dashboard in your browser:**
   - Sign in at `http://127.0.0.1:5173/login` (or connect Discord on `/account`).
   - Open `http://127.0.0.1:5173/dashboard` to switch between your verified Discord servers, inspect `7d / 30d` **CARDOSO ANALYTICS** charts, toggle any of the **10 Bot Modules**, tune per-server **AI Settings**, filter or purge **Moderation Audit Logs**, and view **Support Tickets, XP Leaderboards & Workflows**.
4. **Use CARDOSO ANALYTICS inside Discord:**
   - `/cardoso toggle bot:cardoso-analytics enabled:true`
   - `/analytics overview period:7d`
   - `/analytics moderation period:30d`

## 10. Accessing the Admin Dashboard (Phase 7 — Strict RBAC)

Only verified `ADMIN` accounts can access `/admin` and `/api/admin/*`. Standard customer accounts (`USER`) are strictly blocked (`403 Forbidden`).

1. **Grant your account `ADMIN` clearance** by adding your email to `.env`:
   ```env
   ADMIN_EMAILS=your_email@example.com
   ```
2. **Start (or restart) the API & Web Dashboard:**
   ```powershell
   npm run dev
   ```
3. **Sign in at `http://127.0.0.1:5173/login`** with that email — an amber **Admin** button automatically appears in the top Navbar!
4. **Open `http://127.0.0.1:5173/admin`** to monitor all users, manage roles, revoke sessions, oversee all connected Discord servers & 10-bot adoption, inspect live AI/Voice/RAM system health, and review redacted security audit logs & support inquiries.

## 11. Production Deployment — Render.com & Docker Compose (Phase 8 — v1.0.0)

CARDOSO BOTS v1.0.0 is ready for cloud and self-hosted production deployment:

```powershell
# Run automated security audit before deploying
npm run audit:security
```

- **Render.com Free Blueprint Deploy:** Push to GitHub and connect [`render.yaml`](../render.yaml) in Render Dashboard.
- **Self-Hosted Docker Compose + Nginx TLS:** Run `docker compose up -d --build` (and `--profile tls` once TLS certificates are placed in `docker/certs/`).
- Follow the complete step-by-step instructions, Neon/Supabase free PostgreSQL setup, and backup runbook in **[docs/DEPLOYMENT.md](./DEPLOYMENT.md)**.
