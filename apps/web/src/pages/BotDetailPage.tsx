import {
  ArrowLeft,
  BookOpen,
  Check,
  CheckCircle2,
  Copy,
  Cpu,
  Globe2,
  Lock,
  Shield,
  Sliders,
  Terminal,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CARDOSO_BOTS, getBotBySlug, type BotDefinition } from '@cardoso/shared';
import { BotIcon } from '../components/BotIcon';
import { PhaseBadge, ResourceBadge } from '../components/StatusBadge';
import { fetchBotBySlug } from '../lib/api';

export function BotDetailPage() {
  const { slug = '' } = useParams();
  const [bot, setBot] = useState<BotDefinition | null>(() => getBotBySlug(slug) ?? null);
  const [copiedCommand, setCopiedCommand] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchBotBySlug(slug)
      .then((result) => {
        if (active) setBot(result.bot);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug]);

  const copyCommand = async (usage: string) => {
    try {
      await navigator.clipboard.writeText(usage);
      setCopiedCommand(usage);
      window.setTimeout(() => setCopiedCommand(null), 1600);
    } catch {
      setCopiedCommand(null);
    }
  };

  if (!loading && !bot) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-20 text-center">
        <h1 className="font-display text-3xl font-bold text-white">Bot Module Not Found</h1>
        <p className="mt-3 text-slate-400">
          We could not find a CARDOSO bot matching <code className="font-mono text-cyan-300">{slug}</code>.
        </p>
        <Link to="/marketplace" className="btn-primary mt-6">
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Bot Marketplace</span>
        </Link>
      </div>
    );
  }

  if (!bot) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-20 text-center text-slate-400">
        Loading module specifications...
      </div>
    );
  }

  const relatedBots = CARDOSO_BOTS.filter((item) => item.slug !== bot.slug).slice(0, 3);

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <Link
        to="/marketplace"
        className="inline-flex items-center gap-2 text-sm font-medium text-slate-400 transition hover:text-cyan-300"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>Back to Marketplace</span>
      </Link>

      {/* Header Banner */}
      <div className="glass-panel relative mt-6 overflow-hidden p-8">
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-1.5"
          style={{
            backgroundImage: `linear-gradient(90deg, ${bot.accentFrom}, ${bot.accentTo})`,
          }}
        />
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-start">
          <div className="max-w-3xl">
            <div className="flex flex-wrap items-center gap-3">
              <div
                className="flex h-14 w-14 items-center justify-center rounded-2xl border border-white/15"
                style={{
                  backgroundImage: `linear-gradient(135deg, ${bot.accentFrom}30, ${bot.accentTo}30)`,
                }}
              >
                <BotIcon name={bot.icon} className="h-7 w-7 text-cyan-200" />
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-widest text-cyan-300">
                  {bot.categoryLabel}
                </p>
                <h1 className="font-display text-3xl font-bold text-white sm:text-4xl">
                  {bot.name}
                </h1>
              </div>
            </div>

            <p className="mt-5 text-base leading-relaxed text-slate-200">{bot.longDescription}</p>

            <div className="mt-5 flex flex-wrap gap-2">
              <ResourceBadge profile={bot.resourceProfile} />
              <PhaseBadge phase={bot.releasePhase} />
              {bot.languages.map((lang) => (
                <span
                  key={lang}
                  className="inline-flex items-center gap-1 rounded-full border border-slate-700 bg-obsidian-950 px-2.5 py-0.5 text-[11px] text-slate-300"
                >
                  <Globe2 className="h-3 w-3 text-cyan-400" />
                  {lang}
                </span>
              ))}
            </div>
          </div>

          {/* Honest Installation Readiness Panel */}
          <div className="w-full rounded-2xl border border-cyan-400/30 bg-obsidian-950/90 p-5 lg:w-80">
            <p className="font-mono text-xs font-semibold uppercase tracking-wider text-cyan-300">
              Honest Build Status
            </p>
            <p className="mt-2 text-sm text-slate-200">
              Authentication & server verification are live in{' '}
              <strong className="text-emerald-300">Phase 2</strong>. Live Discord bot installation
              activates in <strong className="text-white">Phase {bot.releasePhase} Runtime</strong>.
            </p>
            <p className="mt-2 text-xs leading-relaxed text-slate-400">
              We never show fake invite buttons or fake database installations. Link your account
              and Discord servers now to prepare for Phase 3+.
            </p>
            <div className="mt-4 flex flex-col gap-2.5">
              <Link to="/login" className="btn-primary w-full py-2.5">
                <Shield className="h-4 w-4" />
                <span>Sign In & Connect Servers</span>
              </Link>
              <Link to="/docs#getting-started" className="btn-secondary w-full py-2.5">
                <BookOpen className="h-4 w-4" />
                <span>Read Setup Guide</span>
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content Grid */}
      <div className="mt-8 grid gap-8 lg:grid-cols-3">
        <div className="space-y-8 lg:col-span-2">
          {/* Capabilities */}
          <section className="glass-panel p-6 sm:p-7">
            <h2 className="font-display text-xl font-bold text-white">Core Capabilities</h2>
            <ul className="mt-4 grid gap-3 sm:grid-cols-2">
              {bot.capabilities.map((cap) => (
                <li
                  key={cap}
                  className="flex items-start gap-2.5 rounded-xl border border-slate-800 bg-obsidian-950/70 p-3.5 text-sm text-slate-200"
                >
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                  <span>{cap}</span>
                </li>
              ))}
            </ul>
          </section>

          {/* Slash Command Explorer */}
          <section className="glass-panel p-6 sm:p-7">
            <div className="flex items-center gap-2">
              <Terminal className="h-5 w-5 text-cyan-400" />
              <h2 className="font-display text-xl font-bold text-white">
                Slash Commands Specification
              </h2>
            </div>
            <p className="mt-1 text-sm text-slate-400">
              Click Copy on any command syntax to reference in your server documentation.
            </p>

            <div className="mt-5 space-y-3">
              {bot.commands.map((cmd) => (
                <div
                  key={cmd.name}
                  className="rounded-xl border border-slate-800 bg-obsidian-950/85 p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <code className="font-mono text-sm font-semibold text-cyan-300">
                        {cmd.usage}
                      </code>
                      <span className="rounded-full border border-slate-700 bg-obsidian-900 px-2 py-0.5 text-[11px] font-medium text-slate-300">
                        {cmd.accessLevel}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => copyCommand(cmd.usage)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-obsidian-900 px-2.5 py-1 text-xs text-slate-300 transition hover:border-cyan-400/50 hover:text-cyan-200"
                    >
                      {copiedCommand === cmd.usage ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-400" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>
                  <p className="mt-2 text-sm text-slate-400">{cmd.description}</p>
                </div>
              ))}
            </div>
          </section>

          {/* Configurable Dashboard Settings Preview */}
          <section className="glass-panel p-6 sm:p-7">
            <div className="flex items-center gap-2">
              <Sliders className="h-5 w-5 text-indigo-400" />
              <h2 className="font-display text-xl font-bold text-white">
                Per-Server Configuration Schema (Phase 6 Dashboard)
              </h2>
            </div>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-800 text-xs uppercase tracking-wider text-slate-400">
                    <th className="pb-3 pr-4">Setting</th>
                    <th className="pb-3 pr-4">Type</th>
                    <th className="pb-3 pr-4">Default</th>
                    <th className="pb-3">Purpose</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {bot.configOptions.map((opt) => (
                    <tr key={opt.key}>
                      <td className="py-3 pr-4 font-medium text-white">{opt.label}</td>
                      <td className="py-3 pr-4 font-mono text-xs text-cyan-300">{opt.type}</td>
                      <td className="py-3 pr-4 font-mono text-xs text-slate-300">
                        {opt.defaultValue}
                      </td>
                      <td className="py-3 text-slate-400">{opt.description}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>

        {/* Right Sidebar: Security, Permissions, Hardware */}
        <aside className="space-y-6">
          <div className="glass-panel p-6">
            <div className="flex items-center gap-2">
              <Lock className="h-5 w-5 text-emerald-400" />
              <h2 className="font-display text-lg font-bold text-white">Privacy & Consent</h2>
            </div>
            <ul className="mt-4 space-y-3 text-sm text-slate-300">
              {bot.privacyGuarantees.map((guarantee) => (
                <li key={guarantee} className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                  <span>{guarantee}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="glass-panel p-6">
            <div className="flex items-center gap-2">
              <Shield className="h-5 w-5 text-cyan-400" />
              <h2 className="font-display text-lg font-bold text-white">
                Required Discord Permissions
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-400">
              Follows principle of least privilege — only requests permissions required for active
              features.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              {bot.requiredPermissions.map((perm) => (
                <span
                  key={perm}
                  className="rounded-lg border border-slate-700 bg-obsidian-950 px-2.5 py-1 font-mono text-xs text-slate-200"
                >
                  {perm}
                </span>
              ))}
            </div>
          </div>

          <div className="glass-panel p-6">
            <div className="flex items-center gap-2">
              <Cpu className="h-5 w-5 text-violet-400" />
              <h2 className="font-display text-lg font-bold text-white">
                Free-First & 8GB RAM Notes
              </h2>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-slate-300">{bot.freeFirstNotes}</p>
            <div className="mt-4 rounded-xl border border-slate-800 bg-obsidian-950/85 p-3.5 text-xs text-slate-300">
              <span className="block font-semibold text-cyan-300">Local Hardware Profile</span>
              <span className="mt-1 block text-slate-400">{bot.ramRecommendation}</span>
            </div>
          </div>
        </aside>
      </div>

      {/* Other Modules */}
      <section className="mt-14 border-t border-slate-800/80 pt-10">
        <h2 className="font-display text-xl font-bold text-white">Explore Other CARDOSO Modules</h2>
        <div className="mt-5 grid gap-4 md:grid-cols-3">
          {relatedBots.map((other) => (
            <Link
              key={other.id}
              to={`/bots/${other.slug}`}
              className="glass-panel flex items-center gap-3.5 p-4 transition hover:border-cyan-400/50"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-700 bg-obsidian-950">
                <BotIcon name={other.icon} className="h-5 w-5 text-cyan-300" />
              </div>
              <div className="min-w-0">
                <p className="truncate font-display text-sm font-bold text-white">{other.name}</p>
                <p className="truncate text-xs text-slate-400">{other.shortTagline}</p>
              </div>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
