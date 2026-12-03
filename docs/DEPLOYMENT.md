# CARDOSO BOTS v1.0.0 — Production Deployment & Operations Guide

This guide covers both **Free Cloud Deployment on Render.com** (via `render.yaml`) and **Self-Hosted Production Deployment with Docker Compose + Nginx TLS**.

---

## Pre-Deployment Verification (Run Locally First)

Before deploying any commit to production, run the automated Phase 8 security audit and full verification suite in Windows PowerShell:

```powershell
npm run audit:security
npm run db:validate
npm run build
npm run typecheck
npm test
```

> **Security Rule:** Never commit `.env`, API keys, Discord bot tokens, `apps/*/data/`, or TLS private keys (`docker/certs/`). The `npm run audit:security` script automatically verifies these protections.

---

## Option 1 — Deploy Web & API to Render.com (Free Tier Blueprint)

The root [`Dockerfile`](../Dockerfile) builds both the **React Frontend (`apps/web/dist`)** and the **Express API (`apps/api/dist`)** into one production container (`SERVE_WEB_DIST=true`). The [`render.yaml`](../render.yaml) Blueprint configures Render automatically.

### Honest Render.com Free Tier Transparency
- **Included Free:** Automatic HTTPS/TLS, custom domain support, 512MB RAM, Docker runtime, and automatic deploys on every `git push`.
- **Unified Web + Embedded Bot Mode (`RUN_EMBEDDED_BOT=true`):** In [`render.yaml`](../render.yaml), `cardoso-bots-web` runs [`scripts/start-prod.mjs`](../scripts/start-prod.mjs), which launches BOTH the Web/API server AND the Discord Bot Engine (with FFmpeg) inside the same container — so your Discord bot comes online automatically with zero extra hosting cost whenever Render is awake!
- **Sleep Limit:** Render Free Web Services spin down after **15 minutes of inactivity** (first visitor waits ~30–60s for cold wake). When Render sleeps, the embedded Discord bot also goes offline until the service wakes up.
- **Ephemeral Local Disk:** Local files inside `/app/apps/api/data` reset on every redeploy/restart. To persist accounts, dashboards, and server settings permanently on Free Tier, attach a **free external PostgreSQL database** (Step 2 below).
- **24/7 Uninterrupted Discord Bot Gateway:** If you need 24/7 uninterrupted bot uptime without Render's 15-minute free sleep limit, set `RUN_EMBEDDED_BOT=false` on the web service and either:
  1. Uncomment the `cardoso-bots-bot` worker in [`render.yaml`](../render.yaml) (requires a paid Render Starter plan), **or**
  2. Run `apps/bot` via Docker Compose on a VPS (`docker compose up -d bot`) or locally (`npm run dev:bot`) connected to the exact same Neon/Supabase `DATABASE_URL`.

### Step 1 — Push Repository to GitHub

Create a new repository on [GitHub](https://github.com/new) (e.g. `cardoso-bots`), then run in Windows PowerShell:

```powershell
git remote add origin https://github.com/YOUR_USERNAME/cardoso-bots.git
git branch -M main
git push -u origin main
```

### Step 2 — Create a Free Persistent PostgreSQL Database (Recommended)

1. Create a free PostgreSQL database on **[Neon.tech](https://neon.tech)** or **[Supabase.com](https://supabase.com)** (no credit card required for free tier).
2. Copy the PostgreSQL connection string (`postgresql://...?sslmode=require`).
3. Push the Prisma 16-table schema once from Windows PowerShell:

```powershell
$env:DATABASE_URL="postgresql://YOUR_NEON_CONNECTION_STRING"
npm run db:push
Remove-Item Env:DATABASE_URL
```

*(If you skip Step 2 during an initial demo test, the server will still boot cleanly in `local-file-fallback` mode, but data will reset whenever Render restarts the container.)*

### Step 3 — Deploy on Render.com via Blueprint

1. Sign in to **[Render Dashboard](https://dashboard.render.com)**.
2. Click **New +** → **Blueprint** → select your GitHub repository (`cardoso-bots`).
3. Render automatically reads [`render.yaml`](../render.yaml) and prompts you for the secret environment variables:

| Environment Variable | Required? | Value / Notes |
|---|---|---|
| `ADMIN_EMAILS` | Recommended | Comma-separated admin email(s), e.g. `cardoso@gmail.com` |
| `DATABASE_URL` | Recommended | Your Neon / Supabase PostgreSQL URL from Step 2 |
| `DISCORD_CLIENT_ID` | For Discord Login | Discord Developer Portal → OAuth2 → Client ID |
| `DISCORD_CLIENT_SECRET` | For Discord Login | Discord Developer Portal → OAuth2 → Client Secret |
| `DISCORD_BOT_TOKEN` | Optional on Web | Enables server bot-presence badges & status checks |
| `GEMINI_API_KEY` | Optional | 1 official free-tier Google AI Studio / Vertex Express key |
| `GROQ_API_KEY` | Optional | 1 official free-tier Groq key (`openai/gpt-oss-20b`) |
| `WEB_BASE_URL` | Auto-detected | Leave blank on first deploy (`RENDER_EXTERNAL_URL` is auto-detected!) or set your custom domain `https://yourdomain.com` |
| `CORS_ORIGIN` | Auto-detected | Leave blank or set `https://cardoso-bots-web.onrender.com` |
| `DISCORD_REDIRECT_URI` | Auto-detected | Leave blank or set `https://YOUR-SERVICE.onrender.com/api/auth/discord/callback` |

*(Note: `SESSION_SECRET` is automatically generated with 256-bit cryptographic entropy by `generateValue: true` in `render.yaml`.)*

4. Click **Apply** and wait ~3–5 minutes for the Docker build to finish.
5. Verify your live deployment:
   - Health API: `https://YOUR-SERVICE.onrender.com/api/health` → `{"status":"ok","version":"1.0.0","phase":8}`
   - Website: `https://YOUR-SERVICE.onrender.com/`
   - Admin Control Center: Register/Sign in with `cardoso@gmail.com` → open `/admin`.

### Step 4 — Register Your Live Render URL in Discord Developer Portal

1. Open [Discord Developer Portal](https://discord.com/developers/applications) → your **CARDOSO BOTS** app → **OAuth2**.
2. Under **Redirects**, click **Add Redirect** and paste:
   ```text
   https://YOUR-SERVICE.onrender.com/api/auth/discord/callback
   ```
3. Click **Save Changes**. Discord OAuth2 login and server syncing now work live over HTTPS!

---

## Option 2 — Full Self-Hosted Production Stack (Docker Compose + Nginx TLS)

Use this option on any Linux VPS (Ubuntu/Debian) or Docker host to run **PostgreSQL 16 + Web/API + 24/7 Discord Bot Engine (with FFmpeg Voice AI) + Nginx HTTPS**.

### 1. Prepare Production `.env`

Copy `.env.example` to `.env` on the server and set strong secrets:

```bash
cp .env.example .env
# Generate a 64-character SESSION_SECRET
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Ensure `.env` includes:
- `NODE_ENV=production`
- `SESSION_SECRET=<64-char-hex>`
- `POSTGRES_USER=cardoso`
- `POSTGRES_PASSWORD=<strong-unique-password>`
- `POSTGRES_DB=cardoso_bots`
- `WEB_BASE_URL=https://yourdomain.com`
- `CORS_ORIGIN=https://yourdomain.com`
- `DISCORD_REDIRECT_URI=https://yourdomain.com/api/auth/discord/callback`
- `ADMIN_EMAILS=cardoso@gmail.com`
- Your Discord & Free-First AI keys (`DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`, `DISCORD_BOT_TOKEN`, `GEMINI_API_KEY`, `GROQ_API_KEY`).

### 2. Build & Launch Core Stack (PostgreSQL + Web/API + Bot)

```bash
docker compose up -d --build
```

Push the Prisma schema into the PostgreSQL container on first launch:

```bash
# Run from a host with Node + DATABASE_URL pointing to Postgres, or via a one-off container:
docker run --rm --network cardoso-bots_default \
  -v "$(pwd)/packages/database/prisma:/prisma:ro" \
  -e DATABASE_URL="postgresql://${POSTGRES_USER}:${POSTGRES_PASSWORD}@postgres:5432/${POSTGRES_DB}?schema=public" \
  node:22-bookworm-slim npx --yes prisma@5.22.0 db push --schema=/prisma/schema.prisma
```

Verify containers and health:

```bash
docker compose ps
curl -s http://127.0.0.1:4000/api/health
```

### 3. Enable Nginx TLS Reverse Proxy (HTTPS Port 80/443)

1. Place your TLS certificate and private key (e.g. from Let's Encrypt Certbot) into `./docker/certs/`:
   - `./docker/certs/fullchain.pem`
   - `./docker/certs/privkey.pem`
2. Start the Nginx TLS profile:
   ```bash
   docker compose --profile tls up -d
   ```
3. Nginx (`docker/nginx.conf`) automatically redirects HTTP → HTTPS, enforces TLS 1.2/1.3, enables HSTS + `X-Frame-Options: DENY` + `X-Content-Type-Options: nosniff`, and applies edge rate limiting on `/api/`.

*(Optional: start the standalone Voice diagnostics container with `docker compose --profile voice up -d`.)*

---

## Option 3 — 24/7 Discord Bot on Free Pterodactyl Panels (Katabump / Bot-Hosting.net)

If you host the **Web + Dashboard** free on **Render.com** and the **Database** free on **Neon.tech**, you can run **only the 24/7 Discord Bot (`apps/bot`)** on any Node.js Pterodactyl panel (no credit card required):

1. Create a **Node.js (v20 or v22)** server on your panel (recommended: `>= 512MB RAM`).
2. Under **Startup**, configure:
   - **Git Repo Address:** `https://github.com/YOUR_USERNAME/cardoso-bots.git`
   - **Branch:** `main`
   - **Main file / App JS file:** `index.js` *(automatically runs `scripts/start-bot-panel.mjs`, which generates Prisma Client, compiles only the 5 lightweight bot workspaces, and launches `apps/bot/dist/index.js` with a 220MB heap cap!)*
3. Under **Files**, create a `.env` file containing:
   ```env
   NODE_ENV=production
   DATABASE_URL=postgresql://YOUR_NEON_URL
   DISCORD_CLIENT_ID=your_client_id
   DISCORD_BOT_TOKEN=your_discord_bot_token
   DISCORD_ENABLE_PRIVILEGED_INTENTS=true
   GEMINI_API_KEY=your_gemini_key
   GEMINI_MODEL=gemini-2.5-flash
   GROQ_API_KEY=your_groq_key
   GROQ_BASE_URL=https://api.groq.com/openai/v1
   GROQ_MODEL=openai/gpt-oss-20b
   ```
4. Click **Start** in the Console tab and wait for `CARDOSO Central Bot Engine (Phase 4) connected to Discord Gateway`.
5. In **Render Dashboard → `cardoso-bots-web` → Environment**, set `RUN_EMBEDDED_BOT=false` so only one Discord bot instance runs at a time!

---

## Database Backup & Restore Runbook

### Daily PostgreSQL Backup (Docker Compose)

```bash
mkdir -p backups
docker exec cardoso-prod-postgres pg_dump -U "${POSTGRES_USER:-cardoso}" "${POSTGRES_DB:-cardoso_bots}" > "backups/cardoso-$(date +%F).sql"
```

### Restore from Backup

```bash
cat backups/cardoso-2026-12-02.sql | docker exec -i cardoso-prod-postgres psql -U "${POSTGRES_USER:-cardoso}" "${POSTGRES_DB:-cardoso_bots}"
```

---

## Production Security Hardening Checklist

- [x] `npm run audit:security` passes `12/12` checks with zero secret leaks.
- [x] `SESSION_SECRET` enforced to `>= 32` characters in production (`apps/api/src/config.ts`).
- [x] `app.set('trust proxy', 1)` enabled behind Render/Nginx so `Secure`, `HttpOnly`, `SameSite=Lax` cookies and real IP rate limits work accurately.
- [x] Strict Helmet CSP + `X-Powered-By` disabled + JSON body cap (`64kb`).
- [x] Strict RBAC: `/api/admin/*` locked behind `requireRole('ADMIN')`; `/api/dashboard/*` & `/api/servers/*` strictly tenant-isolated via `requireGuildAccess`.
- [x] All Docker containers run as non-root `USER node`.
- [x] Voice AI enforces `storeAudioRecordings: false`; Music enforces `validateAuthorizedAudioSource()`.
- [x] Rotate `SESSION_SECRET`, `DISCORD_BOT_TOKEN`, `GEMINI_API_KEY`, and `GROQ_API_KEY` immediately if any credential is ever suspected exposed.
