import {
  ArrowRight,
  AudioWaveform,
  BookOpen,
  Bot,
  CheckCircle2,
  Cpu,
  Globe2,
  Lock,
  Mic,
  Server,
  ShieldCheck,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { CARDOSO_BOTS, DEVELOPMENT_PHASES } from '@cardoso/shared';
import { BotCard } from '../components/BotCard';
import { useLanguage } from '../i18n/LanguageContext';

const VOICE_PIPELINE_STEPS = [
  { label: 'Discord Voice', detail: 'Authorized channel + visible consent', icon: Mic },
  { label: 'Audio Capture', detail: 'Transient memory buffer only', icon: AudioWaveform },
  { label: 'Whisper.cpp STT', detail: 'Local open-source transcription', icon: Cpu },
  { label: 'Central AI Engine', detail: 'Free-tier online + Ollama fallback', icon: Sparkles },
  { label: 'Piper TTS', detail: 'Natural speech synthesis', icon: Volume2 },
  { label: 'Discord Playback', detail: 'Instant /voice stop & mute controls', icon: Server },
];

export function HomePage() {
  const { t } = useLanguage();
  const featuredBots = CARDOSO_BOTS.slice(0, 6);

  return (
    <div className="relative">
      {/* Hero Section */}
      <section className="grid-backdrop relative overflow-hidden border-b border-slate-800/70">
        <div className="mx-auto max-w-7xl px-4 pb-20 pt-16 sm:px-6 sm:pt-24 lg:px-8">
          <div className="mx-auto max-w-4xl text-center">
            <div className="inline-flex items-center gap-2 rounded-full border border-cyan-400/35 bg-cyan-400/10 px-4 py-1.5 text-xs font-semibold tracking-wide text-cyan-200">
              <Sparkles className="h-3.5 w-3.5 text-cyan-300" />
              <span>{t.hero.badge}</span>
            </div>

            <h1 className="mt-7 font-display text-4xl font-bold tracking-tight text-white sm:text-6xl lg:text-7xl">
              {t.hero.titleLine1}{' '}
              <span className="bg-gradient-to-r from-cyan-300 via-sky-400 to-indigo-400 bg-clip-text text-transparent">
                {t.hero.titleLine2}
              </span>
            </h1>

            <p className="mx-auto mt-6 max-w-3xl text-base leading-relaxed text-slate-300 sm:text-lg">
              {t.hero.subtitle}
            </p>

            <div className="mt-9 flex flex-col items-center justify-center gap-4 sm:flex-row">
              <Link to="/marketplace" className="btn-primary w-full sm:w-auto">
                <Bot className="h-4 w-4" />
                <span>{t.hero.ctaMarketplace}</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link to="/docs" className="btn-secondary w-full sm:w-auto">
                <BookOpen className="h-4 w-4" />
                <span>{t.hero.ctaDocs}</span>
              </Link>
            </div>
          </div>

          {/* Metrics Strip */}
          <div className="mx-auto mt-14 grid max-w-5xl grid-cols-2 gap-4 lg:grid-cols-4">
            {[
              { value: '10', label: t.hero.statBots, accent: 'text-cyan-300' },
              { value: 'SO · EN · AR', label: t.hero.statLanguages, accent: 'text-sky-300' },
              { value: '8GB RAM', label: t.hero.statRam, accent: 'text-indigo-300' },
              { value: 'Phase 4 / 8', label: t.hero.statPhase, accent: 'text-emerald-300' },
            ].map((stat) => (
              <div key={stat.label} className="glass-panel p-5 text-center">
                <p className={`font-display text-2xl font-bold sm:text-3xl ${stat.accent}`}>
                  {stat.value}
                </p>
                <p className="mt-1 text-xs font-medium text-slate-400">{stat.label}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Featured Bot Ecosystem */}
      <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-cyan-400">
              Modular Architecture
            </p>
            <h2 className="mt-2 font-display text-3xl font-bold text-white sm:text-4xl">
              {t.sections.ecosystemHeading}
            </h2>
            <p className="mt-3 max-w-2xl text-slate-400">{t.sections.ecosystemSubheading}</p>
          </div>
          <Link to="/marketplace" className="btn-secondary shrink-0">
            <span>{t.sections.viewAllBots}</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="mt-10 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {featuredBots.map((bot) => (
            <BotCard key={bot.id} bot={bot} />
          ))}
        </div>
      </section>

      {/* Engineering Pillars */}
      <section className="border-y border-slate-800/70 bg-obsidian-900/45 py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl">
            <p className="text-xs font-semibold uppercase tracking-widest text-cyan-400">
              Platform Foundations
            </p>
            <h2 className="mt-2 font-display text-3xl font-bold text-white sm:text-4xl">
              {t.sections.pillarsHeading}
            </h2>
            <p className="mt-3 text-slate-400">{t.sections.pillarsSubheading}</p>
          </div>

          <div className="mt-10 grid gap-6 md:grid-cols-2 lg:grid-cols-4">
            {[
              {
                icon: Sparkles,
                title: 'Free-First Central AI',
                description:
                  'Uses a configurable free-tier online AI provider first and automatically falls back to local Ollama — never silently switching to paid services.',
              },
              {
                icon: Globe2,
                title: 'Somali, English & Arabic',
                description:
                  'Dedicated multilingual detection, translation, and natural conversational quality tailored for global and Somali-speaking Discord communities.',
              },
              {
                icon: ShieldCheck,
                title: 'Tenant Isolation & RBAC',
                description:
                  'Strict per-server data isolation, environment-only secrets, Zod input validation, rate limiting, and role-guarded admin controls.',
              },
              {
                icon: Cpu,
                title: '8GB RAM Laptop Ready',
                description:
                  'Resource-intensive AI and Voice workers are separated cleanly so developers can start and stop services independently on Windows.',
              },
            ].map((pillar) => {
              const Icon = pillar.icon;
              return (
                <div key={pillar.title} className="glass-panel p-6">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-cyan-400/30 bg-cyan-400/10 text-cyan-300">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-5 font-display text-lg font-bold text-white">{pillar.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-400">
                    {pillar.description}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Voice AI Architecture Pipeline */}
      <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="glass-panel relative overflow-hidden p-8 sm:p-10">
          <div className="max-w-3xl">
            <span className="inline-flex items-center gap-2 rounded-full border border-violet-400/35 bg-violet-500/10 px-3 py-1 text-xs font-semibold text-violet-200">
              <Lock className="h-3.5 w-3.5" />
              Zero Secret Recording · No Default Audio Storage
            </span>
            <h2 className="mt-4 font-display text-3xl font-bold text-white sm:text-4xl">
              {t.sections.voiceHeading}
            </h2>
            <p className="mt-3 text-slate-300">{t.sections.voiceSubheading}</p>
          </div>

          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
            {VOICE_PIPELINE_STEPS.map((step, index) => {
              const Icon = step.icon;
              return (
                <div
                  key={step.label}
                  className="relative rounded-xl border border-slate-700/60 bg-obsidian-950/85 p-4"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-semibold text-cyan-400">
                      0{index + 1}
                    </span>
                    <Icon className="h-4 w-4 text-sky-300" />
                  </div>
                  <p className="mt-3 font-display text-sm font-bold text-white">{step.label}</p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-400">{step.detail}</p>
                </div>
              );
            })}
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-slate-800/80 pt-6">
            <p className="text-sm text-slate-400">
              Starts with a rock-solid single-speaker MVP in Phase 5 before adding multi-speaker
              interruption handling.
            </p>
            <Link
              to="/bots/cardoso-voice-ai"
              className="inline-flex items-center gap-2 text-sm font-semibold text-cyan-300 hover:text-cyan-200"
            >
              <span>Inspect CARDOSO VOICE AI Specs</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* Transparent 8-Phase Progress */}
      <section className="mx-auto max-w-7xl px-4 pb-8 sm:px-6 lg:px-8">
        <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-cyan-400">
              Honest Build Discipline
            </p>
            <h2 className="mt-2 font-display text-3xl font-bold text-white sm:text-4xl">
              {t.sections.roadmapHeading}
            </h2>
            <p className="mt-3 max-w-2xl text-slate-400">{t.sections.roadmapSubheading}</p>
          </div>
          <Link to="/about#roadmap" className="btn-secondary shrink-0">
            <span>Full Roadmap Details</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {DEVELOPMENT_PHASES.map((item) => (
            <div
              key={item.phase}
              className={`rounded-2xl border p-5 ${
                item.status === 'completed'
                  ? 'border-emerald-400/45 bg-emerald-500/10'
                  : item.status === 'next'
                    ? 'border-cyan-400/45 bg-cyan-500/10'
                    : 'border-slate-800 bg-obsidian-900/65'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-semibold uppercase text-slate-300">
                  Phase {item.phase}
                </span>
                {item.status === 'completed' ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-400/20 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                    <CheckCircle2 className="h-3 w-3" /> Completed
                  </span>
                ) : item.status === 'next' ? (
                  <span className="rounded-full bg-cyan-400/20 px-2.5 py-0.5 text-[11px] font-semibold text-cyan-200">
                    Up Next
                  </span>
                ) : (
                  <span className="rounded-full bg-slate-800 px-2.5 py-0.5 text-[11px] font-medium text-slate-400">
                    Planned
                  </span>
                )}
              </div>
              <h3 className="mt-3 font-display text-base font-bold text-white">
                {item.title.replace(/^Phase \d+ — /, '')}
              </h3>
              <p className="mt-1 text-xs text-cyan-300/90">{item.somaliTitle}</p>
              <p className="mt-2 text-xs leading-relaxed text-slate-400">{item.summary}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
