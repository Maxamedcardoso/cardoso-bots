# Free-First Architecture & Honest Limits Guide

CARDOSO BOTS is designed so developers and community owners can build, verify, and test locally using **free and open-source software** without requiring paid subscriptions upfront.

## Transparency Breakdown

| Component | Free / Open-Source Tooling | Honest Limits | Optional Paid Path (Later) |
|---|---|---|---|
| **Frontend & API** | React, Tailwind CSS, Vite, Node.js, Express, TypeScript | Runs free locally; depends on laptop uptime | VPS or cloud container host for 24/7 public uptime |
| **Bot Runtime** | Discord.js & `@discordjs/voice` | Free Discord Bot API subject to Discord gateway/REST rate limits | Dedicated VPS when hosting many servers |
| **Database** | PostgreSQL + Prisma ORM (local or Docker) | Free locally; limited by laptop disk/RAM | Managed PostgreSQL for production HA & backups |
| **Online AI (Primary)** | Free-tier hosted AI provider adapter | **Not unlimited** — strict provider RPM and daily token caps apply | Administrator-configured paid API billing (opt-in only) |
| **Local AI (Fallback)** | Ollama (`qwen2.5:3b` / `llama3.2:3b`) | Free & offline; uses ~2.5–3.5 GB RAM; slower than cloud GPUs | GPU server for high-concurrency AI chat |
| **Voice AI** | Whisper.cpp + Piper TTS + FFmpeg | 100% open source; single-speaker MVP first for 8GB RAM stability | Dedicated voice node for concurrent voice channels |

## Non-Negotiable Rules

1. CARDOSO BOTS **never silently switches** to paid AI APIs.
2. CARDOSO BOTS **never claims** free AI or free 24/7 hosting is unlimited.
3. Administrators retain full control over AI providers, models, and fallback rules via environment variables and (in Phase 7) the Admin Dashboard.
