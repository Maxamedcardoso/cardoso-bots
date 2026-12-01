import {
  AlertCircle,
  CheckCircle2,
  Database,
  ExternalLink,
  Save,
  Sliders,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type {
  BotConfigValues,
  GuildBotConfigsResponse,
  ServerBotModuleState,
} from '@cardoso/shared';
import { fetchGuildBotConfigs, updateGuildBotConfig } from '../lib/api';
import { BotIcon } from './BotIcon';

interface ServerBotConfigPanelProps {
  guildId: string;
  onClose: () => void;
}

export function ServerBotConfigPanel({ guildId, onClose }: ServerBotConfigPanelProps) {
  const [data, setData] = useState<GuildBotConfigsResponse | null>(null);
  const [drafts, setDrafts] = useState<
    Record<string, { enabled: boolean; config: BotConfigValues }>
  >({});
  const [loading, setLoading] = useState(true);
  const [savingBotId, setSavingBotId] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    setSavedNotice(null);

    fetchGuildBotConfigs(guildId)
      .then((result) => {
        if (!active) return;
        setData(result);
        const initialDrafts: Record<string, { enabled: boolean; config: BotConfigValues }> = {};
        for (const mod of result.modules) {
          initialDrafts[mod.bot.id] = {
            enabled: mod.enabled,
            config: { ...mod.config },
          };
        }
        setDrafts(initialDrafts);
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to load server bot configs.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [guildId]);

  const handleToggle = (botId: string) => {
    setDrafts((prev) => {
      const current = prev[botId];
      if (!current) return prev;
      return {
        ...prev,
        [botId]: { ...current, enabled: !current.enabled },
      };
    });
  };

  const handleFieldChange = (botId: string, key: string, value: string | number | boolean) => {
    setDrafts((prev) => {
      const current = prev[botId];
      if (!current) return prev;
      return {
        ...prev,
        [botId]: {
          ...current,
          config: { ...current.config, [key]: value },
        },
      };
    });
  };

  const handleSave = async (mod: ServerBotModuleState) => {
    const draft = drafts[mod.bot.id];
    if (!draft) return;

    setSavingBotId(mod.bot.id);
    setError(null);
    setSavedNotice(null);

    try {
      const updated = await updateGuildBotConfig(guildId, mod.bot.id, {
        enabled: draft.enabled,
        config: draft.config,
      });

      setData((prev) =>
        prev
          ? {
              ...prev,
              modules: prev.modules.map((item) =>
                item.bot.id === updated.bot.id ? updated : item
              ),
            }
          : prev
      );
      setDrafts((prev) => ({
        ...prev,
        [updated.bot.id]: {
          enabled: updated.enabled,
          config: { ...updated.config },
        },
      }));
      setSavedNotice(
        `${updated.bot.name} saved (${updated.enabled ? 'ENABLED' : 'DISABLED'}) for ${data?.guildName ?? guildId}.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save configuration.');
    } finally {
      setSavingBotId(null);
    }
  };

  return (
    <section className="glass-panel mt-8 border-cyan-400/40 p-6 sm:p-8">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800 pb-5">
        <div>
          <div className="flex items-center gap-2 text-cyan-300">
            <Sliders className="h-5 w-5" />
            <span className="font-mono text-xs font-semibold uppercase tracking-wider">
              Phase 3 Central Bot Configuration
            </span>
          </div>
          <h2 className="mt-1 font-display text-2xl font-bold text-white">
            {data ? data.guildName : `Server ${guildId}`}
          </h2>
          {data && (
            <div className="mt-2 flex flex-wrap items-center gap-2.5 text-xs">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-700 bg-obsidian-950 px-2.5 py-0.5 font-mono text-slate-300">
                <Database className="h-3 w-3 text-cyan-400" />
                {data.storageEngine}
              </span>
              <span
                className={`rounded-full px-2.5 py-0.5 font-mono text-[11px] font-semibold ${
                  data.botPresent
                    ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-400/35'
                    : 'bg-amber-500/15 text-amber-200 ring-1 ring-amber-400/35'
                }`}
              >
                {data.botPresent ? 'Bot Present in Server' : 'Bot Not Yet Invited'}
              </span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {data?.inviteUrl && (
            <a
              href={data.inviteUrl}
              target="_blank"
              rel="noreferrer"
              className="btn-primary py-2"
            >
              <span>Invite Bot to Server</span>
              <ExternalLink className="h-4 w-4" />
            </a>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close server bot configuration"
            className="btn-secondary py-2"
          >
            <X className="h-4 w-4" />
            <span>Close</span>
          </button>
        </div>
      </div>

      {savedNotice && (
        <div
          role="status"
          className="mt-5 flex items-center gap-2 rounded-xl border border-emerald-400/45 bg-emerald-500/10 p-3.5 text-xs text-emerald-200"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          <span>{savedNotice}</span>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="mt-5 flex items-center gap-2 rounded-xl border border-rose-400/45 bg-rose-500/10 p-3.5 text-xs text-rose-200"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <p className="py-12 text-center text-sm text-slate-400">
          Loading modular bot settings for this server...
        </p>
      ) : (
        <div className="mt-6 grid gap-5 md:grid-cols-2">
          {data?.modules.map((mod) => {
            const draft = drafts[mod.bot.id] ?? { enabled: mod.enabled, config: mod.config };
            return (
              <div
                key={mod.bot.id}
                className={`rounded-2xl border p-5 transition ${
                  draft.enabled
                    ? 'border-cyan-400/45 bg-obsidian-950/90'
                    : 'border-slate-800 bg-obsidian-950/65'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-700 bg-obsidian-900 text-cyan-300">
                      <BotIcon name={mod.bot.icon} className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="font-display text-base font-bold text-white">
                        {mod.bot.name}
                      </h3>
                      <p className="text-[11px] text-slate-400">
                        {mod.bot.categoryLabel} · Phase {mod.bot.releasePhase} Runtime
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={draft.enabled}
                    aria-label={`Toggle ${mod.bot.name}`}
                    onClick={() => handleToggle(mod.bot.id)}
                    className={`rounded-full px-3 py-1 font-mono text-xs font-semibold transition ${
                      draft.enabled
                        ? 'bg-emerald-400 text-obsidian-950'
                        : 'border border-slate-700 bg-obsidian-900 text-slate-400 hover:text-white'
                    }`}
                  >
                    {draft.enabled ? 'ENABLED' : 'DISABLED'}
                  </button>
                </div>

                {/* Module Configuration Options */}
                <div className="mt-4 space-y-3 border-t border-slate-800/80 pt-4">
                  {mod.bot.configOptions.map((opt) => {
                    const currentVal = draft.config[opt.key];
                    const inputId = `${mod.bot.id}-${opt.key}`;

                    return (
                      <div key={opt.key} className="flex flex-col gap-1">
                        <label htmlFor={inputId} className="text-xs font-semibold text-slate-300">
                          {opt.label}
                        </label>
                        {opt.type === 'boolean' ? (
                          <label className="inline-flex items-center gap-2 text-xs text-slate-300">
                            <input
                              id={inputId}
                              type="checkbox"
                              checked={Boolean(currentVal)}
                              onChange={(e) =>
                                handleFieldChange(mod.bot.id, opt.key, e.target.checked)
                              }
                              className="h-4 w-4 rounded border-slate-700 bg-obsidian-900 text-cyan-400 focus:ring-cyan-400"
                            />
                            <span>{opt.description}</span>
                          </label>
                        ) : opt.type === 'number' ? (
                          <input
                            id={inputId}
                            type="number"
                            min={0}
                            max={100000}
                            value={Number(currentVal ?? 0)}
                            onChange={(e) =>
                              handleFieldChange(mod.bot.id, opt.key, Number(e.target.value))
                            }
                            className="rounded-lg border border-slate-700/80 bg-obsidian-900 px-3 py-1.5 text-xs text-white focus:border-cyan-400 focus:outline-none"
                          />
                        ) : (
                          <input
                            id={inputId}
                            type="text"
                            maxLength={200}
                            value={String(currentVal ?? '')}
                            onChange={(e) =>
                              handleFieldChange(mod.bot.id, opt.key, e.target.value)
                            }
                            className="rounded-lg border border-slate-700/80 bg-obsidian-900 px-3 py-1.5 text-xs text-white focus:border-cyan-400 focus:outline-none"
                          />
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-slate-800/80 pt-3">
                  <span className="font-mono text-[10px] text-slate-500">
                    {mod.updatedAt
                      ? `Saved ${new Date(mod.updatedAt).toLocaleTimeString()}`
                      : 'Default settings'}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleSave(mod)}
                    disabled={savingBotId === mod.bot.id}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-400 px-3 py-1.5 text-xs font-semibold text-obsidian-950 transition hover:brightness-110 disabled:opacity-60"
                  >
                    <Save className="h-3.5 w-3.5" />
                    <span>{savingBotId === mod.bot.id ? 'Saving...' : 'Save Settings'}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
