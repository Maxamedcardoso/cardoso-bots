import { Database, RotateCcw, Search, SlidersHorizontal } from 'lucide-react';
import { useEffect, useState } from 'react';
import { CARDOSO_BOTS, type BotDefinition } from '@cardoso/shared';
import { BotCard } from '../components/BotCard';
import { useLanguage } from '../i18n/LanguageContext';
import { fetchBots } from '../lib/api';

const CATEGORIES = [
  { id: 'all', label: 'All Categories' },
  { id: 'ai-voice', label: 'AI & Voice' },
  { id: 'moderation-safety', label: 'Moderation & Safety' },
  { id: 'community-support', label: 'Community & Support' },
  { id: 'engagement', label: 'Engagement' },
  { id: 'utility-analytics', label: 'Utility & Data' },
] as const;

const RESOURCES = [
  { id: 'all', label: 'All RAM Profiles' },
  { id: 'light', label: 'Light RAM (<50 MB)' },
  { id: 'medium', label: 'Moderate RAM' },
  { id: 'heavy-optional', label: 'Independent Worker' },
] as const;

export function MarketplacePage() {
  const { t } = useLanguage();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<string>('all');
  const [resource, setResource] = useState<string>('all');
  const [bots, setBots] = useState<BotDefinition[]>([...CARDOSO_BOTS]);
  const [source, setSource] = useState<'api' | 'local-catalog'>('local-catalog');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);

    fetchBots({ category, search, resource })
      .then((result) => {
        if (!active) return;
        setBots(result.bots);
        setSource(result.source);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [category, search, resource]);

  const handleReset = () => {
    setSearch('');
    setCategory('all');
    setResource('all');
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-cyan-400">
            Modular Ecosystem · 10 Services
          </p>
          <h1 className="mt-2 font-display text-3xl font-bold text-white sm:text-5xl">
            {t.marketplace.title}
          </h1>
          <p className="mt-3 max-w-3xl text-slate-300">{t.marketplace.subtitle}</p>
        </div>

        <div className="inline-flex items-center gap-2 self-start rounded-full border border-slate-700/80 bg-obsidian-900 px-3.5 py-1.5 text-xs text-slate-300 md:self-auto">
          <Database className="h-3.5 w-3.5 text-cyan-400" />
          <span>
            Source: {source === 'api' ? 'Live Express API (/api/bots)' : 'Shared Catalog Module'}
          </span>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="glass-panel mt-8 p-5">
        <div className="grid gap-4 lg:grid-cols-12">
          <div className="relative lg:col-span-6">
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

          <div className="flex items-center gap-2 lg:col-span-4">
            <SlidersHorizontal className="h-4 w-4 shrink-0 text-slate-400" />
            <select
              value={resource}
              onChange={(event) => setResource(event.target.value)}
              aria-label="Filter by RAM profile"
              className="w-full rounded-xl border border-slate-700/80 bg-obsidian-950/90 px-3.5 py-2.5 text-sm text-slate-100 focus:border-cyan-400 focus:outline-none focus:ring-2 focus:ring-cyan-400/30"
            >
              {RESOURCES.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center justify-between gap-2 lg:col-span-2 lg:justify-end">
            <span className="font-mono text-xs text-slate-400">
              {loading ? 'Filtering...' : `${bots.length} / ${CARDOSO_BOTS.length} bots`}
            </span>
            {(search || category !== 'all' || resource !== 'all') && (
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-obsidian-850 px-2.5 py-1.5 text-xs font-medium text-cyan-300 hover:border-cyan-400/50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset</span>
              </button>
            )}
          </div>
        </div>

        {/* Category Pills */}
        <div className="mt-4 flex flex-wrap gap-2" role="tablist" aria-label="Bot categories">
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
                  : 'border border-slate-700/70 bg-obsidian-950/70 text-slate-300 hover:border-cyan-400/45 hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Results Grid */}
      {bots.length === 0 ? (
        <div className="glass-panel mt-10 p-12 text-center">
          <p className="text-base font-medium text-slate-200">{t.marketplace.emptyState}</p>
          <button type="button" onClick={handleReset} className="btn-secondary mt-4">
            <RotateCcw className="h-4 w-4" />
            <span>{t.marketplace.resetFilters}</span>
          </button>
        </div>
      ) : (
        <div className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {bots.map((bot) => (
            <BotCard key={bot.id} bot={bot} />
          ))}
        </div>
      )}
    </div>
  );
}
