import { CheckCircle2, Cpu, Globe2, Layers, ShieldCheck, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import { DEVELOPMENT_PHASES, type DevelopmentPhase } from '@cardoso/shared';
import { fetchPlatformStatus } from '../lib/api';

export function AboutPage() {
  const [phases, setPhases] = useState<DevelopmentPhase[]>([...DEVELOPMENT_PHASES]);
  const [apiConnected, setApiConnected] = useState<boolean>(false);

  useEffect(() => {
    let active = true;
    fetchPlatformStatus().then((result) => {
      if (!active) return;
      setPhases(result.data.phases);
      setApiConnected(result.apiReachable);
    });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
      <div className="max-w-4xl">
        <p className="text-xs font-semibold uppercase tracking-widest text-cyan-400">
          About CARDOSO BOTS
        </p>
        <h1 className="mt-2 font-display text-3xl font-bold text-white sm:text-5xl">
          Not Just One Bot — A Unified Global Community Ecosystem.
        </h1>
        <p className="mt-5 text-base leading-relaxed text-slate-300 sm:text-lg">
          Most Discord servers juggle ten disconnected bots with conflicting permissions, opaque
          pricing, weak Somali or Arabic language support, and messy configuration commands.{' '}
          <strong className="text-white">CARDOSO BOTS</strong> unifies ten independent, modular
          services under one secure, free-first platform engineered from the ground up.
        </p>
      </div>

      {/* Principles */}
      <div className="mt-12 grid gap-6 md:grid-cols-2 lg:grid-cols-4">
        {[
          {
            icon: Layers,
            title: 'Modular By Design',
            body: 'Every bot (AI, Voice, Moderator, Tickets, Welcome, Translator, Gaming, Music, Automation, Analytics) is independently configurable and toggleable per server.',
          },
          {
            icon: Globe2,
            title: 'Truly Multilingual',
            body: 'Built with deep attention to Somali (Soomaali), English, and Arabic — empowering diaspora, educational, and global communities equally.',
          },
          {
            icon: ShieldCheck,
            title: 'Privacy & Security First',
            body: 'Tenant isolation guarantees one customer never views another server’s data. Voice AI requires visible consent and stores zero audio by default.',
          },
          {
            icon: Cpu,
            title: '8GB RAM Practicality',
            body: 'Runs smoothly locally on a standard Windows 8GB RAM laptop with free open-source tooling, separating heavy Ollama and Voice processes so they run on demand.',
          },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.title} className="glass-panel p-6">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-cyan-400/30 bg-cyan-400/10 text-cyan-300">
                <Icon className="h-5 w-5" />
              </div>
              <h2 className="mt-4 font-display text-lg font-bold text-white">{card.title}</h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-400">{card.body}</p>
            </div>
          );
        })}
      </div>

      {/* Free-First Pledge */}
      <section className="glass-panel mt-12 p-8">
        <div className="flex items-center gap-2 text-cyan-300">
          <Sparkles className="h-5 w-5" />
          <span className="text-xs font-semibold uppercase tracking-widest">
            Honest Free-First Engineering
          </span>
        </div>
        <h2 className="mt-2 font-display text-2xl font-bold text-white">
          Zero Hidden Paid Switches. Zero Unrealistic Promises.
        </h2>
        <p className="mt-3 max-w-4xl text-sm leading-relaxed text-slate-300">
          CARDOSO BOTS prioritizes free and open-source technologies so anyone can run and verify
          the local prototype without paid subscriptions. At the same time, we are transparent:
          free-tier online AI providers enforce rate limits, local Ollama models depend on your
          laptop RAM, and 24/7 global cloud hosting eventually requires a VPS or paid cloud tier
          when scaling beyond local development.
        </p>
      </section>

      {/* Detailed 8-Phase Roadmap */}
      <section id="roadmap" className="mt-16 scroll-mt-24">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-cyan-400">
              Engineering Execution Plan
            </p>
            <h2 className="mt-1 font-display text-3xl font-bold text-white">
              8-Phase Development Roadmap
            </h2>
          </div>
          <span className="rounded-full border border-slate-700 bg-obsidian-900 px-3 py-1 font-mono text-xs text-slate-300">
            {apiConnected ? 'Live Status from /api/platform/status' : 'Local Phase Manifest'}
          </span>
        </div>

        <div className="mt-8 space-y-4">
          {phases.map((phase) => (
            <div
              key={phase.phase}
              className={`glass-panel p-6 ${
                phase.status === 'completed'
                  ? 'border-emerald-400/40'
                  : phase.status === 'next'
                    ? 'border-cyan-400/40'
                    : ''
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <span className="font-mono text-xs font-semibold text-cyan-400">
                    {phase.somaliTitle}
                  </span>
                  <h3 className="mt-1 font-display text-xl font-bold text-white">{phase.title}</h3>
                </div>
                <span
                  className={`rounded-full px-3 py-1 text-xs font-semibold ${
                    phase.status === 'completed'
                      ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-400/35'
                      : phase.status === 'next'
                        ? 'bg-cyan-500/15 text-cyan-200 ring-1 ring-cyan-400/35'
                        : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  {phase.status === 'completed'
                    ? 'Completed & Tested'
                    : phase.status === 'next'
                      ? 'Next Phase'
                      : 'Scheduled'}
                </span>
              </div>
              <p className="mt-2 text-sm text-slate-300">{phase.summary}</p>
              <ul className="mt-4 grid gap-2 sm:grid-cols-2">
                {phase.deliverables.map((item) => (
                  <li key={item} className="flex items-start gap-2 text-xs text-slate-400">
                    <CheckCircle2
                      className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                        phase.status === 'completed' ? 'text-emerald-400' : 'text-slate-600'
                      }`}
                    />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
