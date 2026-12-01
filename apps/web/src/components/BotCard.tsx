import { ArrowUpRight, Globe2, Terminal } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { BotDefinition } from '@cardoso/shared';
import { BotIcon } from './BotIcon';
import { PhaseBadge, ResourceBadge } from './StatusBadge';
import { useLanguage } from '../i18n/LanguageContext';

interface BotCardProps {
  bot: BotDefinition;
}

export function BotCard({ bot }: BotCardProps) {
  const { t } = useLanguage();

  return (
    <article className="group glass-panel relative flex h-full flex-col justify-between overflow-hidden p-6 transition duration-300 hover:-translate-y-1 hover:border-cyan-400/45 hover:shadow-glow">
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-1 opacity-80 transition group-hover:opacity-100"
        style={{
          backgroundImage: `linear-gradient(90deg, ${bot.accentFrom}, ${bot.accentTo})`,
        }}
      />

      <div>
        <div className="mb-4 flex items-start justify-between gap-3">
          <div
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-white/10 shadow-inner"
            style={{
              backgroundImage: `linear-gradient(135deg, ${bot.accentFrom}28, ${bot.accentTo}28)`,
            }}
          >
            <BotIcon name={bot.icon} className="h-6 w-6 text-cyan-200" />
          </div>

          <div className="flex flex-wrap justify-end gap-1.5">
            <ResourceBadge profile={bot.resourceProfile} />
            <PhaseBadge phase={bot.releasePhase} />
          </div>
        </div>

        <p className="text-xs font-semibold uppercase tracking-wider text-cyan-300/90">
          {bot.categoryLabel}
        </p>
        <h3 className="mt-1 font-display text-xl font-bold tracking-tight text-white">
          {bot.name}
        </h3>
        <p className="mt-2 text-sm leading-relaxed text-slate-300">{bot.shortTagline}</p>

        <div className="mt-4 flex flex-wrap items-center gap-3 text-xs text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <Terminal className="h-3.5 w-3.5 text-cyan-400" />
            {bot.commands.length} commands
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Globe2 className="h-3.5 w-3.5 text-indigo-400" />
            {bot.languages.slice(0, 2).join(', ')}
            {bot.languages.length > 2 ? ' +' : ''}
          </span>
        </div>
      </div>

      <div className="mt-6 border-t border-slate-800/80 pt-4">
        <Link
          to={`/bots/${bot.slug}`}
          className="inline-flex w-full items-center justify-between rounded-xl border border-slate-700/70 bg-obsidian-850/90 px-4 py-2.5 text-sm font-semibold text-slate-100 transition group-hover:border-cyan-400/50 group-hover:bg-obsidian-800 group-hover:text-cyan-200"
        >
          <span>{t.marketplace.viewDetails}</span>
          <ArrowUpRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
        </Link>
      </div>
    </article>
  );
}
