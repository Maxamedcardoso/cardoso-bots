# CARDOSO BOTS — Development Status

**Last Updated:** 2026-12-02  
**Current Phase:** Phase 5 — Voice AI & Authorized Music  
**Overall Progress:** 5 / 8 Phases Complete

---

## Phase Summary Matrix

| Phase | Name | Status | Verification Notes |
|---|---|---|---|
| **Phase 1** | Foundation (Monorepo, Git, Website, Marketplace, Docs, Base API) | **Completed & Verified** | Verified build, typecheck, tests, and live API smoke test |
| **Phase 2** | Authentication (Discord OAuth2, User Accounts, Sessions, Permissions) | **Completed & Verified** | Verified scrypt, HttpOnly sessions, Discord OAuth2 CSRF + AES-256-GCM, RBAC, and tenant isolation |
| **Phase 3** | Central Bot Engine (Discord.js, PostgreSQL, Prisma, Modular Registry) | **Completed & Verified** | Verified `prisma validate`, `prisma generate`, Discord.js engine, config APIs, background jobs & logger |
| **Phase 4** | Core Bots & Free-First Central AI Engine | **Completed & Verified** | Verified Free-First Gemini/Groq/Ollama AI Engine, Somali/Arabic/English detection, and 7 core modular bots |
| **Phase 5** | Voice AI Pipeline & Authorized Music | **Completed & Verified** | Verified 7-workspace build, 43/43 automated tests (PCM->WAV, consent-first Whisper->AI->Piper pipeline, copyright-compliant Music), and live voice worker diagnostics |
| **Phase 6** | Customer Dashboard & Analytics | **Next (Awaiting Approval)** | Do not start until Phase 5 is reviewed & approved |
| **Phase 7** | Admin Dashboard & RBAC Monitoring | Planned | — |
| **Phase 8** | Full Testing, Security Audit & Docker/Nginx Deployment | Planned | — |

---

## Phase 5 Deliverables Completed

1. **Independent Voice AI Service (`apps/voice` — `@cardoso/voice`)**
   - Pure TypeScript 48kHz stereo PCM → 16kHz mono RIFF/WAVE encoder (`src/audio/pcmWav.ts`) requiring zero C++ compilation on Windows.
   - `WhisperCppSttAdapter` (`src/stt/whisperAdapter.ts`) with unconditional temp file deletion in `finally {}` (enforcing zero default recording storage).
   - `PiperTtsAdapter` + `WindowsSapiTtsAdapter` fallback (`src/tts/piperAdapter.ts`).
   - `VoiceSessionManager` (`src/pipeline/voiceSessionManager.ts`) implementing a stable **Single-Speaker MVP**:
     - Visible consent notice upon `/voice join` (listening starts **OFF**).
     - Explicit moderator opt-in via `/voice listen enabled:true`.
     - Single-speaker turn lock to protect 8GB RAM CPU/memory.
     - Instant `/voice mute`, `/voice stop`, and `/voice leave` controls.
   - `DiscordVoiceBridge` (`src/discordVoiceBridge.ts`) using `@discordjs/voice`, `opusscript`, `libsodium-wrappers`, and `prism-media` with disconnect recovery.
   - Independently runnable diagnostic worker (`npm run dev:voice`) + local toolchain probe (`ffmpeg`, `whisper.cpp`, `piper-tts`).
2. **Copyright-Compliant CARDOSO MUSIC (`apps/voice/src/music/musicQueueManager.ts`, `apps/bot/src/modules/musicModule.ts`)**
   - Strict `validateAuthorizedAudioSource()` allowing HTTPS direct audio streams and approved public-domain/licensed hosts while rejecting unauthorized scraping/ripping URLs and local SSRF addresses.
   - Playback-only privacy invariant (never listens to voice channels) and Voice AI coexistence guard.
   - Slash commands: `/music play`, `/music queue`, `/music pause`, `/music resume`, `/music skip`, `/music stop`.
3. **Discord Bot Voice & Music Modules (`apps/bot`)**
   - Registered **CARDOSO VOICE AI** (`/voice join|listen|mute|stop|ask|status|leave`) and **CARDOSO MUSIC** (`/music play|queue|pause|resume|skip|stop`) — 9 of 10 CARDOSO bots now have live modular runtime handlers.
   - Added non-privileged `GatewayIntentBits.GuildVoiceStates` to `CardosoBotEngine`.
4. **Voice Diagnostics API & Web Card (`apps/api`, `apps/web`)**
   - `GET /api/voice/status` exposing real binary readiness and privacy invariants.
   - `VoiceStatusCard` on `/account` showing FFmpeg, Whisper.cpp, and Piper TTS status with exact Windows setup commands.

---

## Phase 5 Verification Evidence (2026-12-02)

- `npm run build` — **Passed** across all 7 workspaces (`shared`, `database`, `ai`, `voice`, `api`, `bot`, `web` bundle `96.77 kB` gzip)
- Automated Test Suites — **43 / 43 Passed**:
  - `@cardoso/shared` (`vitest run`) — **3 / 3 Passed**
  - `@cardoso/database` (`vitest run`) — **4 / 4 Passed**
  - `@cardoso/ai` (`vitest run`) — **5 / 5 Passed**
  - `@cardoso/voice` (`vitest run`) — **3 / 3 Passed**
  - `@cardoso/api` (`vitest run` + `supertest`) — **15 / 15 Passed**
  - `@cardoso/bot` (`vitest run`) — **5 / 5 Passed**
  - `@cardoso/web` (`vitest run` + React Testing Library) — **8 / 8 Passed**
- Live Voice Worker Diagnostic Check (`node apps/voice/dist/worker.js`) — **Passed** (exit 0)
