import type { DevelopmentPhase, FreeFirstTierItem } from './types.js';

export const DEVELOPMENT_PHASES: readonly DevelopmentPhase[] = [
  {
    phase: 1,
    title: 'Phase 1 — Foundation',
    somaliTitle: 'Marxaladda 1aad — Aasaaska Platform-ka',
    status: 'completed',
    summary:
      'Monorepo structure, Git initialization, premium responsive website, 10-bot marketplace, documentation hub, and foundational Express API.',
    deliverables: [
      'Workspace monorepo (@cardoso/shared, @cardoso/api, @cardoso/web)',
      'Git repository & environment template (.env.example)',
      'Responsive website with English, Somali, and Arabic UI support',
      'Bot Marketplace & 10 dedicated bot detail pages',
      'Documentation hub, Contact/Support API, and automated tests',
    ],
  },
  {
    phase: 2,
    title: 'Phase 2 — Authentication',
    somaliTitle: 'Marxaladda 2aad — Xaqiijinta & Discord OAuth2',
    status: 'completed',
    summary:
      'Discord OAuth2 login, user accounts, scrypt password hashing, HttpOnly encrypted sessions, connected Discord server discovery, and RBAC permission verification.',
    deliverables: [
      'Discord OAuth2 flow with cryptographic single-use CSRF state validation',
      'User accounts & memory-hard scrypt password hashing',
      'Connected Discord server listing filtered strictly by Manage Guild / Admin rights',
      'HttpOnly hashed sessions, AES-256-GCM token encryption & RBAC middleware',
    ],
  },
  {
    phase: 3,
    title: 'Phase 3 — Central Bot Engine',
    somaliTitle: 'Marxaladda 3aad — Mashiinka Dhexe ee Bot-yada',
    status: 'completed',
    summary:
      'Discord.js modular bot registry, PostgreSQL + Prisma ORM database schema, per-server configuration management, background jobs, and structured redacting logging.',
    deliverables: [
      'PostgreSQL schema & Prisma ORM package (@cardoso/database) + lightweight Docker Compose',
      'Modular Discord.js slash-command & event engine (@cardoso/bot) registering all 10 bots',
      'Tenant-isolated per-server bot toggle & configuration management API + UI',
      'Secret-redacting structured logger & background job scheduler',
    ],
  },
  {
    phase: 4,
    title: 'Phase 4 — Core Bots & Free-First AI Engine',
    somaliTitle: 'Marxaladda 4aad — Bot-yada Muhiimka ah & Mashiinka AI',
    status: 'completed',
    summary:
      'Shared Free-First Central AI Engine (single-key Gemini + Groq/OpenAI-compatible + Local Ollama fallback) powering CARDOSO AI, Translator, Moderator, Welcome, Tickets, Gaming, and Automation.',
    deliverables: [
      'Central AI Engine (@cardoso/ai) with Somali/English/Arabic detection, guardrails, opt-in memory & Ollama fallback',
      'CARDOSO AI & CARDOSO TRANSLATOR live slash commands & web AI playground',
      'CARDOSO MODERATOR, WELCOME, TICKETS, GAMING & AUTOMATION modular handlers + tenant-isolated data store',
    ],
  },
  {
    phase: 5,
    title: 'Phase 5 — Voice AI & Audio',
    somaliTitle: 'Marxaladda 5aad — Codka AI (Voice AI) & Muusigga',
    status: 'completed',
    summary:
      'Independent Voice AI worker (Discord Voice -> Whisper.cpp STT -> Central AI -> Piper TTS -> Playback) with strict single-speaker MVP consent controls and copyright-compliant CARDOSO MUSIC.',
    deliverables: [
      'Independent @cardoso/voice service optimized for 8GB RAM Windows laptops',
      'Single-speaker MVP voice pipeline with visible consent notice & zero default audio storage',
      'Immediate /voice stop, /voice mute, /voice listen & /voice leave controls',
      'Copyright-compliant CARDOSO MUSIC queue player (/music play, queue, pause, resume, skip, stop)',
    ],
  },
  {
    phase: 6,
    title: 'Phase 6 — Customer Dashboard',
    somaliTitle: 'Marxaladda 6aad — Dashboard-ka Macmiilka',
    status: 'completed',
    summary:
      'Tenant-isolated customer dashboard for managing Discord servers, bot installations, feature toggles, AI personalities, moderation logs, and CARDOSO ANALYTICS.',
    deliverables: [
      'Dedicated multi-server Customer Dashboard (/dashboard) with strict tenant isolation',
      'Live per-bot configuration editors, Discord Invite links & AI settings console',
      'CARDOSO ANALYTICS (Bot #10) with privacy-conscious usage rollups & moderation log controls',
    ],
  },
  {
    phase: 7,
    title: 'Phase 7 — Admin Dashboard',
    somaliTitle: 'Marxaladda 7aad — Dashboard-ka Maamulka (Admin)',
    status: 'completed',
    summary:
      'Role-based administrator portal for user & server oversight, AI provider management, system health, security events, and support inquiry review.',
    deliverables: [
      'Strict RBAC guarding all /admin views and /api/admin/* endpoints',
      'User role management, session revocation, and 10-bot server fleet monitoring',
      'Live AI/Voice/RAM system health diagnostics, redacted security audit events & support inbox',
    ],
  },
  {
    phase: 8,
    title: 'Phase 8 — Testing & Production Deployment',
    somaliTitle: 'Marxaladda 8aad — Tijaabin Dhamaystiran & Daahfur',
    status: 'completed',
    summary:
      'End-to-end verification, automated security hardening audit, Render.com Blueprint (render.yaml), Dockerfiles, docker-compose.yml, Nginx TLS reverse proxy, and production operations runbooks.',
    deliverables: [
      'Full 7-workspace automated unit, integration, RBAC & security audit pass',
      'Production multi-stage Dockerfiles, docker-compose.yml, Nginx TLS & Render.com Blueprint (render.yaml)',
      'Complete production deployment, backup & operations documentation (docs/DEPLOYMENT.md)',
    ],
  },
] as const;

export const FREE_FIRST_MATRIX: readonly FreeFirstTierItem[] = [
  {
    layer: 'Web, API & Bot Runtime',
    freeOption: 'React, Tailwind CSS, Node.js, Express, TypeScript, Discord.js',
    limitsAndNotes: '100% free & open source locally on Windows (8GB RAM friendly).',
    optionalPaidPath: 'VPS or cloud container hosting when scaling to 24/7 public uptime.',
  },
  {
    layer: 'Database & ORM',
    freeOption: 'PostgreSQL + Prisma ORM (local or Docker)',
    limitsAndNotes: '100% free locally; local storage bounded by laptop disk and RAM.',
    optionalPaidPath: 'Managed PostgreSQL (Supabase/Neon/RDS) for high-availability production.',
  },
  {
    layer: 'Online AI Inference',
    freeOption: 'Configurable free-tier hosted AI provider adapter',
    limitsAndNotes: 'Not unlimited — subject to provider requests-per-minute and daily token caps.',
    optionalPaidPath: 'Administrator-approved API billing only if manually configured later.',
  },
  {
    layer: 'Local AI Fallback',
    freeOption: 'Ollama (small 3B quantized model e.g. qwen2.5:3b / llama3.2:3b)',
    limitsAndNotes: 'Free & offline; requires ~2.5–3.5 GB RAM. Run independently on 8GB laptops.',
    optionalPaidPath: 'Dedicated GPU server for faster multi-server concurrent AI inference.',
  },
  {
    layer: 'Voice AI Pipeline',
    freeOption: 'Whisper.cpp (STT) + Piper (TTS) + FFmpeg',
    limitsAndNotes: '100% open source; single-speaker MVP first to stay smooth on 8GB RAM.',
    optionalPaidPath: 'Dedicated voice worker node for large multi-channel communities.',
  },
  {
    layer: 'Hosting & 24/7 Uptime',
    freeOption: 'Local Windows development + GitHub + Docker',
    limitsAndNotes: 'Local laptop runs when powered on; free cloud tiers have sleep/compute limits.',
    optionalPaidPath: 'Paid Linux VPS ($5–$20/mo) + Nginx + TLS when ready for global 24/7 production.',
  },
] as const;
