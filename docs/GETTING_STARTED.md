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
