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

Open `http://127.0.0.1:5173` in your browser to explore the website, multilingual switcher (`EN / SO / AR`), Bot Marketplace, individual bot pages, documentation, and live API-backed support form.
