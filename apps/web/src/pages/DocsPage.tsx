import {
  BookOpen,
  Cpu,
  Layers,
  Lock,
  Mic,
  Search,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CARDOSO_BOTS, FREE_FIRST_MATRIX } from '@cardoso/shared';
import { CodeBlock } from '../components/CodeBlock';

interface DocSection {
  id: string;
  title: string;
  keywords: string;
  icon: React.ComponentType<{ className?: string }>;
}

const DOC_SECTIONS: DocSection[] = [
  {
    id: 'getting-started',
    title: 'Windows 8GB RAM Setup',
    keywords: 'windows powershell install npm run dev setup prerequisites node git',
    icon: Terminal,
  },
  {
    id: 'architecture',
    title: 'Modular Monorepo Architecture',
    keywords: 'architecture monorepo apps web api packages shared postgres prisma bot voice',
    icon: Layers,
  },
  {
    id: 'free-first',
    title: 'Free-First AI & Transparent Limits',
    keywords: 'free first ollama hosted ai provider limits paid hosting vps ram',
    icon: Cpu,
  },
  {
    id: 'voice-privacy',
    title: 'Voice AI & Consent Policy',
    keywords: 'voice whisper piper ffmpeg consent no recording storage single speaker mvp',
    icon: Mic,
  },
  {
    id: 'security',
    title: 'Security & Tenant Isolation',
    keywords: 'security oauth2 rbac env secrets helmet rate limit zod tenant isolation',
    icon: ShieldCheck,
  },
  {
    id: 'modules',
    title: 'All 10 Bot Modules Reference',
    keywords: 'bots ai voice moderator tickets welcome translator gaming music automation analytics',
    icon: BookOpen,
  },
];

export function DocsPage() {
  const [filter, setFilter] = useState('');

  const normalizedFilter = filter.trim().toLowerCase();
  const visibleSections = DOC_SECTIONS.filter(
    (section) =>
      !normalizedFilter ||
      section.title.toLowerCase().includes(normalizedFilter) ||
      section.keywords.includes(normalizedFilter)
  );

  const isVisible = (id: string) => visibleSections.some((section) => section.id === id);

  return (
    <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
      <div className="max-w-3xl">
        <p className="text-xs font-semibold uppercase tracking-widest text-cyan-400">
          Phase 1 Initial Documentation
        </p>
        <h1 className="mt-2 font-display text-3xl font-bold text-white sm:text-5xl">
          CARDOSO BOTS Documentation
        </h1>
        <p className="mt-3 text-slate-300">
          Exact Windows commands, architecture notes, free-first transparency, and security
          standards for building and running CARDOSO BOTS locally and in production.
        </p>
      </div>

      <div className="mt-10 grid gap-8 lg:grid-cols-12">
        {/* Sidebar TOC */}
        <aside className="lg:col-span-3">
          <div className="glass-panel sticky top-24 p-4">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={filter}
                onChange={(event) => setFilter(event.target.value)}
                placeholder="Filter docs..."
                aria-label="Filter documentation sections"
                className="w-full rounded-xl border border-slate-700/80 bg-obsidian-950 py-2 pl-9 pr-3 text-xs text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
              />
            </div>

            <nav className="mt-4 space-y-1" aria-label="Documentation sections">
              {visibleSections.map((section) => {
                const Icon = section.icon;
                return (
                  <a
                    key={section.id}
                    href={`#${section.id}`}
                    className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-slate-300 transition hover:bg-slate-800/70 hover:text-cyan-200"
                  >
                    <Icon className="h-4 w-4 shrink-0 text-cyan-400" />
                    <span>{section.title}</span>
                  </a>
                );
              })}
            </nav>
          </div>
        </aside>

        {/* Main Documentation Content */}
        <div className="space-y-10 lg:col-span-9">
          {visibleSections.length === 0 && (
            <div className="glass-panel p-8 text-center text-slate-300">
              No documentation section matched &ldquo;{filter}&rdquo;.
            </div>
          )}

          {isVisible('getting-started') && (
            <section id="getting-started" className="glass-panel scroll-mt-24 p-6 sm:p-8">
              <h2 className="font-display text-2xl font-bold text-white">
                1. Windows 8GB RAM Setup (PowerShell)
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-300">
                CARDOSO BOTS Phase 1 requires only <strong className="text-white">Node.js 20+</strong>{' '}
                (verified on Node v22.17.0) and <strong className="text-white">Git</strong>. Heavy
                services like Ollama and Whisper.cpp are separated so your 8GB RAM Windows laptop
                stays responsive.
              </p>

              <div className="mt-5 space-y-4">
                <CodeBlock
                  title="Windows PowerShell — Copy Environment & Install Dependencies"
                  code={`Copy-Item .env.example .env\nnpm install\nnpm run build`}
                />
                <CodeBlock
                  title="Windows PowerShell — Start Phase 1 Website & API Together"
                  code={`npm run dev`}
                />
                <CodeBlock
                  title="Windows PowerShell — Start Services Independently (Low RAM Mode)"
                  code={`# Terminal 1 (API only on http://127.0.0.1:4000)\nnpm run dev:api\n\n# Terminal 2 (Web UI only on http://127.0.0.1:5173)\nnpm run dev:web`}
                />
                <CodeBlock
                  title="Windows PowerShell — Run Full Automated Verification Suite"
                  code={`npm run typecheck\nnpm test`}
                />
              </div>
            </section>
          )}

          {isVisible('architecture') && (
            <section id="architecture" className="glass-panel scroll-mt-24 p-6 sm:p-8">
              <h2 className="font-display text-2xl font-bold text-white">
                2. Modular Monorepo Architecture
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-300">
                The repository uses lightweight native npm workspaces so shared bot contracts,
                backend APIs, frontend pages, and upcoming bot/voice workers stay cleanly separated
                without duplicating definitions.
              </p>
              <div className="mt-5">
                <CodeBlock
                  title="Project Directory Layout"
                  language="text"
                  code={`cardoso-bots/\n├── packages/\n│   └── shared/       # Canonical 10-bot catalog, TypeScript types, phase manifests\n├── apps/\n│   ├── api/          # Express + TypeScript REST API (Helmet, CORS, Rate Limit, Zod)\n│   ├── web/          # React + Vite + Tailwind + Router + Multilingual UI (EN/SO/AR)\n│   ├── bot/          # [Phase 3+] Discord.js modular central bot runtime\n│   └── voice/        # [Phase 5+] Independent Voice AI worker (Whisper.cpp + Piper)\n├── prisma/           # [Phase 3+] PostgreSQL schema & migrations\n├── infra/            # [Phase 8+] Docker Compose & Nginx production configs\n└── docs/             # Setup, Free-First limits, and security documentation`}
                />
              </div>
            </section>
          )}

          {isVisible('free-first') && (
            <section id="free-first" className="glass-panel scroll-mt-24 p-6 sm:p-8">
              <h2 className="font-display text-2xl font-bold text-white">
                3. Free-First AI & Transparent Limits
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-300">
                CARDOSO BOTS prioritizes free, open-source tooling locally and free-tier online
                providers with automatic local Ollama fallback. We explicitly reject misleading
                &ldquo;unlimited free AI&rdquo; or &ldquo;unlimited free 24/7 hosting&rdquo; claims.
              </p>

              <div className="mt-5 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-800 text-xs uppercase tracking-wider text-slate-400">
                      <th className="pb-3 pr-4">Layer</th>
                      <th className="pb-3 pr-4">Free / Open-Source Path</th>
                      <th className="pb-3 pr-4">Honest Limits</th>
                      <th className="pb-3">Optional Paid Scale Path</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {FREE_FIRST_MATRIX.map((row) => (
                      <tr key={row.layer}>
                        <td className="py-3.5 pr-4 font-semibold text-white">{row.layer}</td>
                        <td className="py-3.5 pr-4 text-cyan-200">{row.freeOption}</td>
                        <td className="py-3.5 pr-4 text-slate-300">{row.limitsAndNotes}</td>
                        <td className="py-3.5 text-slate-400">{row.optionalPaidPath}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {isVisible('voice-privacy') && (
            <section id="voice-privacy" className="glass-panel scroll-mt-24 p-6 sm:p-8">
              <div className="flex items-center gap-2 text-violet-300">
                <Lock className="h-5 w-5" />
                <h2 className="font-display text-2xl font-bold text-white">
                  4. Voice AI & Privacy Consent Policy
                </h2>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-slate-300">
                Starting in Phase 5, CARDOSO VOICE AI will implement a single-speaker MVP voice
                conversation pipeline before expanding to multi-speaker interruption handling. Every
                deployment enforces strict consent rules:
              </p>
              <ul className="mt-4 list-disc space-y-2 pl-5 text-sm text-slate-300">
                <li>
                  <strong className="text-white">Visible Consent Notice:</strong> Whenever the bot
                  joins a voice channel, it posts a clear listening indicator in the linked text
                  channel. Secret recording is strictly prohibited.
                </li>
                <li>
                  <strong className="text-white">No Default Recording Storage:</strong> Captured
                  audio chunks are processed transiently in memory for Whisper.cpp transcription and
                  discarded immediately.
                </li>
                <li>
                  <strong className="text-white">Immediate User Controls:</strong> Members can stop
                  playback (<code className="font-mono text-cyan-300">/voice stop</code>) or
                  moderators can mute/disconnect the bot immediately.
                </li>
                <li>
                  <strong className="text-white">Independent 8GB RAM Service:</strong> Voice AI runs
                  in its own process so it can be stopped completely when not in active testing.
                </li>
              </ul>
            </section>
          )}

          {isVisible('security') && (
            <section id="security" className="glass-panel scroll-mt-24 p-6 sm:p-8">
              <h2 className="font-display text-2xl font-bold text-white">
                5. Security & Tenant Isolation Standards
              </h2>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                {[
                  {
                    title: 'Zero Hardcoded Secrets',
                    text: 'Discord tokens, OAuth secrets, database URLs, and AI API keys live strictly inside local .env files excluded via .gitignore.',
                  },
                  {
                    title: 'Input Validation & Rate Limits',
                    text: 'Every Express endpoint validates payloads via Zod schemas and applies Helmet headers, strict CORS origins, and express-rate-limit protection.',
                  },
                  {
                    title: 'Strict Tenant Isolation',
                    text: 'Starting in Phase 2 & 6, every dashboard query filters by authenticated user and verified Discord guild Manage Server permissions.',
                  },
                  {
                    title: 'Role-Based Admin Guarding',
                    text: 'Administrator tools (Phase 7) require explicit server-verified ADMIN roles — standard customer accounts can never elevate privileges.',
                  },
                ].map((item) => (
                  <div
                    key={item.title}
                    className="rounded-xl border border-slate-800 bg-obsidian-950/80 p-4"
                  >
                    <h3 className="font-display text-base font-bold text-cyan-200">{item.title}</h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-400">{item.text}</p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {isVisible('modules') && (
            <section id="modules" className="glass-panel scroll-mt-24 p-6 sm:p-8">
              <h2 className="font-display text-2xl font-bold text-white">
                6. All 10 Bot Modules Quick Reference
              </h2>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {CARDOSO_BOTS.map((bot) => (
                  <Link
                    key={bot.id}
                    to={`/bots/${bot.slug}`}
                    className="flex items-center justify-between rounded-xl border border-slate-800 bg-obsidian-950/80 p-4 transition hover:border-cyan-400/50"
                  >
                    <div>
                      <p className="font-display text-sm font-bold text-white">{bot.name}</p>
                      <p className="mt-0.5 text-xs text-slate-400">{bot.categoryLabel}</p>
                    </div>
                    <span className="font-mono text-xs text-cyan-300">Phase {bot.releasePhase}</span>
                  </Link>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
