import { ArrowUpRight, Terminal } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { BotDefinition } from '@cardoso/shared';
import { BotIcon } from './BotIcon';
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
        <div className="mb-4 flex items-center justify-between gap-3">
          <div
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-white/10 shadow-inner"
            style={{
              backgroundImage: `linear-gradient(135deg, ${bot.accentFrom}30, ${bot.accentTo}30)`,
            }}
          >
            <BotIcon name={bot.icon} className="h-6 w-6 text-cyan-200" />
          </div>

          <span className="rounded-full border border-emerald-400/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
            {bot.categoryLabel}
          </span>
        </div>

        <h3 className="font-display text-lg font-bold tracking-tight text-white">{bot.name}</h3>
        <p className="mt-2 text-sm leading-relaxed text-slate-400">{bot.shortTagline}</p>
      </div>

      <div className="mt-5 flex items-center justify-between border-t border-slate-800/70 pt-4">
        <span className="inline-flex items-center gap-1.5 text-xs text-slate-400">
          <Terminal className="h-3.5 w-3.5 text-cyan-400" />
          {bot.commands.length} commands
        </span>

        <Link
          to={`/bots/${bot.slug}`}
          className="inline-flex items-center gap-1 text-xs font-semibold text-cyan-300 transition hover:text-cyan-200"
        >
          <span>{t.marketplace.viewDetails}</span>
          <ArrowUpRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
        </Link>
      </div>
    </article>
  );
}
