import { PlusCircle, RotateCcw, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { CARDOSO_BOTS, type BotDefinition } from '@cardoso/shared';
import { BotCard } from '../components/BotCard';
import { DISCORD_BOT_INVITE_URL } from '../config/invite';
import { useLanguage } from '../i18n/LanguageContext';
import { fetchBots } from '../lib/api';

const CATEGORIES = [
  { id: 'all', label: 'All' },
  { id: 'ai-voice', label: 'AI & Voice' },
  { id: 'moderation-safety', label: 'Moderation' },
  { id: 'community-support', label: 'Community' },
  { id: 'engagement', label: 'Engagement' },
  { id: 'utility-analytics', label: 'Utility & Analytics' },
] as const;

export function MarketplacePage() {
  const { t } = useLanguage();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<string>('all');
  const [bots, setBots] = useState<BotDefinition[]>([...CARDOSO_BOTS]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);

    fetchBots({ category, search, resource: 'all' })
      .then((result) => {
        if (!active) return;
        setBots(result.bots);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [category, search]);

  const handleReset = () => {
    setSearch('');
    setCategory('all');
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div>
          <h1 className="font-display text-3xl font-bold text-white sm:text-5xl">
            {t.marketplace.title}
          </h1>
          <p className="mt-2 max-w-2xl text-slate-400">{t.marketplace.subtitle}</p>
        </div>

        <a
          href={DISCORD_BOT_INVITE_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="btn-primary shrink-0 self-start md:self-auto"
        >
          <PlusCircle className="h-4 w-4" />
          <span>{t.nav.addToDiscord}</span>
        </a>
      </div>

      {/* Clean Search & Category Tabs */}
      <div className="glass-panel mt-8 p-4 sm:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative flex-1 lg:max-w-md">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={t.marketplace.searchPlaceholder}
              aria-label="Search CARDOSO bots"
              className="w-full rounded-xl border border-slate-700/80 bg-obsidian-950/90 py-2.5 pl-10 pr-4 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none focus:ring-2 focus:ring-cyan-400/30"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Bot categories">
            {CATEGORIES.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={category === item.id}
                onClick={() => setCategory(item.id)}
                className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                  category === item.id
                    ? 'bg-cyan-400 text-obsidian-950 shadow-glow'
                    : 'border border-slate-800 bg-obsidian-950/70 text-slate-300 hover:border-cyan-400/45 hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}

            {(search || category !== 'all') && (
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-obsidian-850 px-3 py-2 text-xs font-medium text-cyan-300 hover:border-cyan-400/50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>{t.marketplace.resetFilters}</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Results Grid */}
      {bots.length === 0 && !loading ? (
        <div className="glass-panel mt-10 p-12 text-center">
          <p className="text-base font-medium text-slate-200">{t.marketplace.emptyState}</p>
          <button type="button" onClick={handleReset} className="btn-secondary mt-4">
            <RotateCcw className="h-4 w-4" />
            <span>{t.marketplace.resetFilters}</span>
          </button>
        </div>
      ) : (
        <div className="mt-8 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {bots.map((bot) => (
            <BotCard key={bot.id} bot={bot} />
          ))}
        </div>
      )}
    </div>
  );
}
