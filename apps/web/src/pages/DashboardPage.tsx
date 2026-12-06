import {
  AlertCircle,
  BarChart3,
  Bot,
  CheckCircle2,
  ExternalLink,
  LayoutDashboard,
  Lock,
  Music,
  Save,
  Server,
  ShieldAlert,
  Sliders,
  Sparkles,
  Ticket,
  Trash2,
  Trophy,
  Workflow,
} from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type {
  AiPersonalityId,
  CustomerDashboardOverviewResponse,
  GuildActivityOverviewResponse,
  GuildAnalyticsResponse,
  ModerationLogEntry,
} from '@cardoso/shared';
import { useAuth } from '../auth/AuthContext';
import { AiEnginePlayground } from '../components/AiEnginePlayground';
import { MusicQuranStudio } from '../components/MusicQuranStudio';
import { ServerBotConfigPanel } from '../components/ServerBotConfigPanel';
import { TicketsStudioPanel } from '../components/TicketsStudioPanel';
import { VoiceStatusCard } from '../components/VoiceStatusCard';
import {
  fetchCustomerDashboardOverview,
  fetchGuildActivityOverview,
  fetchGuildAnalytics,
  fetchGuildBotConfigs,
  fetchGuildModerationLogs,
  purgeGuildModerationLogs,
  saveGuildAiSettings,
} from '../lib/api';

type DashboardTab = 'analytics' | 'media' | 'tickets' | 'bots' | 'ai' | 'moderation' | 'community';

export function DashboardPage() {
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();

  const [overview, setOverview] = useState<CustomerDashboardOverviewResponse | null>(null);
  const [selectedGuildId, setSelectedGuildId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<DashboardTab>('analytics');
  const [periodDays, setPeriodDays] = useState<7 | 30>(7);

  const [analytics, setAnalytics] = useState<GuildAnalyticsResponse | null>(null);
  const [activity, setActivity] = useState<GuildActivityOverviewResponse | null>(null);
  const [modLogs, setModLogs] = useState<ModerationLogEntry[]>([]);
  const [modFilter, setModFilter] = useState<string>('ALL');

  // Dedicated AI Settings state
  const [aiEnabled, setAiEnabled] = useState(false);
  const [aiPersonality, setAiPersonality] = useState<AiPersonalityId>('helpful-global');
  const [aiRetentionDays, setAiRetentionDays] = useState(7);
  const [aiOllamaFallback, setAiOllamaFallback] = useState(true);
  const [savingAi, setSavingAi] = useState(false);

  // Music & Qur'an Studio state synced from server config
  const [mediaMusicCfg, setMediaMusicCfg] = useState<{
    enabled: boolean;
    defaultVolume: number;
    defaultLoopMode: 'off' | 'track' | 'queue';
    defaultRadioStation: 'lofi' | 'chill' | 'pop' | 'jazz' | 'quran' | 'somali';
  }>({
    enabled: false,
    defaultVolume: 85,
    defaultLoopMode: 'off',
    defaultRadioStation: 'lofi',
  });
  const [mediaQuranCfg, setMediaQuranCfg] = useState({
    enabled: false,
    defaultReciter: 'alafasy',
    defaultRadioStation: 'abdulbasit',
    defaultVolume: 85,
    autoNextSurah: true,
  });

  const [confirmPurge, setConfirmPurge] = useState(false);
  const [purging, setPurging] = useState(false);
  const [loadingOverview, setLoadingOverview] = useState(true);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadOverview = useCallback(async (silent = false) => {
    if (!silent) {
      setLoadingOverview(true);
    }
    setError(null);
    try {
      const data = await fetchCustomerDashboardOverview();
      setOverview(data);
      setSelectedGuildId((prev) => {
        if (prev && data.servers.some((s) => s.guildId === prev)) {
          return prev;
        }
        return data.servers[0]?.guildId ?? null;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load dashboard.');
    } finally {
      if (!silent) {
        setLoadingOverview(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!authLoading && !user) {
      navigate('/login', { replace: true });
      return;
    }
    if (user) {
      void loadOverview();
    }
  }, [authLoading, user, navigate, loadOverview]);

  const loadSelectedGuildDetails = useCallback(
    async (guildId: string, days: 7 | 30, filter: string) => {
      setError(null);
      try {
        const [analyticsData, activityData, logsData, botConfigs] = await Promise.all([
          fetchGuildAnalytics(guildId, days),
          fetchGuildActivityOverview(guildId),
          fetchGuildModerationLogs(guildId, filter),
          fetchGuildBotConfigs(guildId),
        ]);
        setAnalytics(analyticsData);
        setActivity(activityData);
        setModLogs(logsData);

        const aiMod = botConfigs.modules.find((m) => m.bot.id === 'cardoso-ai');
        if (aiMod) {
          setAiEnabled(aiMod.enabled);
          const p = aiMod.config.personality;
          setAiPersonality(
            p === 'formal' || p === 'community' || p === 'coder' ? p : 'helpful-global'
          );
          setAiRetentionDays(Number(aiMod.config.memoryRetentionDays ?? 7));
          setAiOllamaFallback(aiMod.config.fallbackToOllama !== false);
        }

        const musicMod = botConfigs.modules.find((m) => m.bot.id === 'cardoso-music');
        if (musicMod) {
          const lm = musicMod.config.defaultLoopMode;
          const rs = musicMod.config.defaultRadioStation;
          setMediaMusicCfg({
            enabled: musicMod.enabled,
            defaultVolume: Number(musicMod.config.defaultVolume ?? 85),
            defaultLoopMode: lm === 'track' || lm === 'queue' ? lm : 'off',
            defaultRadioStation:
              rs === 'chill' || rs === 'pop' || rs === 'jazz' || rs === 'quran' || rs === 'somali'
                ? rs
                : 'lofi',
          });
        }

        const quranMod = botConfigs.modules.find((m) => m.bot.id === 'cardoso-quran');
        if (quranMod) {
          setMediaQuranCfg({
            enabled: quranMod.enabled,
            defaultReciter:
              typeof quranMod.config.defaultReciter === 'string'
                ? quranMod.config.defaultReciter
                : 'alafasy',
            defaultRadioStation:
              typeof quranMod.config.defaultRadioStation === 'string'
                ? quranMod.config.defaultRadioStation
                : 'abdulbasit',
            defaultVolume: Number(quranMod.config.defaultVolume ?? 85),
            autoNextSurah: quranMod.config.autoNextSurah !== false,
          });
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to load server metrics.');
      }
    },
    []
  );

  useEffect(() => {
    if (selectedGuildId) {
      void loadSelectedGuildDetails(selectedGuildId, periodDays, modFilter);
    }
  }, [selectedGuildId, periodDays, modFilter, loadSelectedGuildDetails]);

  const handleSaveAiSettings = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedGuildId) return;
    setSavingAi(true);
    setError(null);
    setFeedback(null);
    try {
      await saveGuildAiSettings(selectedGuildId, {
        enabled: aiEnabled,
        personality: aiPersonality,
        memoryRetentionDays: aiRetentionDays,
        fallbackToOllama: aiOllamaFallback,
      });
      setFeedback('Server AI settings saved securely for this Discord server.');
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save AI settings.');
    } finally {
      setSavingAi(false);
    }
  };

  const handlePurgeLogs = async () => {
    if (!selectedGuildId) return;
    if (!confirmPurge) {
      setConfirmPurge(true);
      return;
    }
    setPurging(true);
    setError(null);
    setFeedback(null);
    try {
      const result = await purgeGuildModerationLogs(selectedGuildId);
      setConfirmPurge(false);
      setModLogs([]);
      setFeedback(result.message);
      await loadSelectedGuildDetails(selectedGuildId, periodDays, modFilter);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to purge logs.');
    } finally {
      setPurging(false);
    }
  };

  if (authLoading || loadingOverview || !user) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-20 text-center text-slate-400">
        Loading your tenant-isolated Customer Dashboard...
      </div>
    );
  }

  const selectedServer =
    overview?.servers.find((s) => s.guildId === selectedGuildId) ?? null;

  const maxDailyCount = Math.max(
    1,
    ...(analytics?.dailyCommands.map((d) => d.count) ?? [1])
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-cyan-400/35 bg-cyan-400/10 px-3 py-1 text-xs font-semibold text-cyan-200">
            <LayoutDashboard className="h-3.5 w-3.5" />
            <span>Phase 6 Customer Dashboard · Tenant-Isolated</span>
          </div>
          <h1 className="mt-3 font-display text-3xl font-bold text-white sm:text-4xl">
            Welcome, {user.displayName}
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Manage your connected Discord servers, toggle all 10 CARDOSO bots, configure AI, and
            inspect privacy-conscious analytics &amp; moderation logs.
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <Link to="/account" className="btn-secondary py-2">
            <Server className="h-4 w-4" />
            <span>Discord Sync &amp; Sessions</span>
          </Link>
        </div>
      </div>

      {/* Global Totals KPI Strip */}
      {overview && (
        <div className="mt-8 grid grid-cols-2 gap-4 lg:grid-cols-5">
          {[
            { label: 'Managed Servers', value: overview.totals.serversCount, accent: 'text-cyan-300' },
            { label: 'Enabled Bot Modules', value: overview.totals.enabledBotsTotal, accent: 'text-emerald-300' },
            { label: 'Commands (30d)', value: overview.totals.commandsExecutedTotal, accent: 'text-sky-300' },
            { label: 'Moderation Actions', value: overview.totals.moderationActionsTotal, accent: 'text-amber-300' },
            { label: 'Open Tickets', value: overview.totals.openTicketsTotal, accent: 'text-violet-300' },
          ].map((kpi) => (
            <div key={kpi.label} className="glass-panel p-4">
              <p className="text-xs font-medium text-slate-400">{kpi.label}</p>
              <p className={`mt-1 font-display text-2xl font-bold ${kpi.accent}`}>{kpi.value}</p>
            </div>
          ))}
        </div>
      )}

      {feedback && (
        <div
          role="status"
          className="mt-6 flex items-center gap-2 rounded-xl border border-emerald-400/45 bg-emerald-500/10 p-3.5 text-sm text-emerald-200"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          <span>{feedback}</span>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="mt-6 flex items-center gap-2 rounded-xl border border-rose-400/45 bg-rose-500/10 p-3.5 text-sm text-rose-200"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
          <span>{error}</span>
        </div>
      )}

      {/* No Connected Servers Empty State */}
      {overview && overview.servers.length === 0 ? (
        <div className="glass-panel mt-8 p-10 text-center">
          <Server className="mx-auto h-10 w-10 text-cyan-400" />
          <h2 className="mt-4 font-display text-2xl font-bold text-white">
            Connect Your Discord Account to Manage Servers
          </h2>
          <p className="mx-auto mt-2 max-w-lg text-sm text-slate-400">
            CARDOSO BOTS never fabricates placeholder servers. Connect your Discord account via
            OAuth2 on the Account page to see every server where you hold Owner, Administrator, or
            Manage Server permission.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link to="/account" className="btn-primary">
              <span>Go to Account &amp; Connect Discord</span>
            </Link>
            <Link to="/marketplace" className="btn-secondary">
              <span>Browse 10 Bot Modules</span>
            </Link>
          </div>
          <AiEnginePlayground />
        </div>
      ) : (
        <div className="mt-8 grid gap-8 lg:grid-cols-12">
          {/* Left Sidebar: Server Switcher */}
          <aside className="space-y-4 lg:col-span-3">
            <div className="glass-panel p-4">
              <p className="px-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                Your Discord Servers ({overview?.servers.length ?? 0})
              </p>
              <div className="mt-3 space-y-2">
                {overview?.servers.map((srv) => {
                  const active = srv.guildId === selectedGuildId;
                  return (
                    <button
                      key={srv.guildId}
                      type="button"
                      onClick={() => {
                        setSelectedGuildId(srv.guildId);
                        setConfirmPurge(false);
                        setFeedback(null);
                      }}
                      className={`w-full rounded-xl border p-3 text-left transition ${
                        active
                          ? 'border-cyan-400/60 bg-cyan-400/15 text-white'
                          : 'border-slate-800 bg-obsidian-950/75 text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-display text-sm font-bold">{srv.name}</span>
                        <span className="rounded-full bg-obsidian-900 px-2 py-0.5 font-mono text-[10px] text-cyan-300">
                          {srv.enabledBotsCount}/11
                        </span>
                      </div>
                      <div className="mt-1 flex items-center justify-between text-[11px] text-slate-400">
                        <span>{srv.accessRole}</span>
                        <span>{srv.botPresent ? 'Bot Active' : 'Not Invited'}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="glass-panel p-4 text-xs text-slate-400">
              <div className="flex items-center gap-2 font-semibold text-emerald-300">
                <Lock className="h-4 w-4" />
                <span>Tenant Isolation Verified</span>
              </div>
              <p className="mt-1.5 leading-relaxed">
                All queries are scoped strictly to your verified Discord guild permissions. No other
                customer can view or modify these settings.
              </p>
            </div>
          </aside>

          {/* Right Main Console */}
          <div className="lg:col-span-9">
            {selectedServer && (
              <>
                {/* Selected Server Bar + Tabs */}
                <div className="glass-panel p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="font-display text-2xl font-bold text-white">
                        {selectedServer.name}
                      </h2>
                      <p className="font-mono text-xs text-slate-400">
                        Guild ID: {selectedServer.guildId} · Role: {selectedServer.accessRole}
                      </p>
                    </div>
                    {selectedServer.inviteUrl && (
                      <a
                        href={selectedServer.inviteUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="btn-primary py-2"
                      >
                        <span>Invite Bot to Server</span>
                        <ExternalLink className="h-4 w-4" />
                      </a>
                    )}
                  </div>

                  {selectedServer.suspended && (
                    <div
                      role="alert"
                      className="mt-4 flex items-start gap-2.5 rounded-xl border border-rose-500/50 bg-rose-500/15 p-3.5 text-xs text-rose-200"
                    >
                      <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                      <div>
                        <p className="font-semibold text-white">
                          CARDOSO BOTS is currently suspended for this server
                        </p>
                        <p className="mt-0.5 text-rose-200/90">
                          {selectedServer.suspendedReason ||
                            'Bot commands and configuration changes are paused by platform administration. Contact support to restore access.'}
                        </p>
                      </div>
                    </div>
                  )}

                  <div
                    className="mt-5 flex flex-wrap gap-2 border-t border-slate-800 pt-4"
                    role="tablist"
                    aria-label="Customer dashboard sections"
                  >
                    {(
                      [
                        { id: 'analytics', label: 'Analytics & Usage', icon: BarChart3 },
                        { id: 'media', label: 'Music & Qur’an Studio', icon: Music },
                        { id: 'tickets', label: 'Tickets Studio', icon: Ticket },
                        { id: 'bots', label: '11 Bot Modules', icon: Bot },
                        { id: 'ai', label: 'AI Settings', icon: Sparkles },
                        { id: 'moderation', label: 'Moderation & Tickets', icon: ShieldAlert },
                        { id: 'community', label: 'XP, Workflows & Voice', icon: Trophy },
                      ] as const
                    ).map((tab) => {
                      const Icon = tab.icon;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          role="tab"
                          aria-selected={activeTab === tab.id}
                          onClick={() => setActiveTab(tab.id)}
                          className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                            activeTab === tab.id
                              ? 'bg-cyan-400 text-obsidian-950'
                              : 'border border-slate-800 bg-obsidian-950 text-slate-300 hover:border-cyan-400/45 hover:text-white'
                          }`}
                        >
                          <Icon className="h-3.5 w-3.5" />
                          <span>{tab.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* TAB 1: ANALYTICS & USAGE */}
                {activeTab === 'analytics' && analytics && (
                  <div className="mt-6 space-y-6">
                    <div className="glass-panel p-6">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <h3 className="font-display text-xl font-bold text-white">
                            CARDOSO ANALYTICS — Server Insights
                          </h3>
                          <p className="mt-1 text-xs text-slate-400">{analytics.privacyNotice}</p>
                        </div>
                        <div className="flex gap-1.5 rounded-xl border border-slate-800 bg-obsidian-950 p-1">
                          {([7, 30] as const).map((days) => (
                            <button
                              key={days}
                              type="button"
                              onClick={() => setPeriodDays(days)}
                              className={`rounded-lg px-3 py-1 font-mono text-xs font-semibold ${
                                periodDays === days
                                  ? 'bg-cyan-400 text-obsidian-950'
                                  : 'text-slate-300 hover:text-white'
                              }`}
                            >
                              {days}d
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-4">
                        <div className="rounded-xl border border-slate-800 bg-obsidian-950/85 p-4">
                          <p className="text-xs text-slate-400">Commands ({periodDays}d)</p>
                          <p className="mt-1 font-display text-2xl font-bold text-cyan-300">
                            {analytics.summary.totalCommands}
                          </p>
                        </div>
                        <div className="rounded-xl border border-slate-800 bg-obsidian-950/85 p-4">
                          <p className="text-xs text-slate-400">Moderation ({periodDays}d)</p>
                          <p className="mt-1 font-display text-2xl font-bold text-amber-300">
                            {analytics.summary.totalModerationActions}
                          </p>
                        </div>
                        <div className="rounded-xl border border-slate-800 bg-obsidian-950/85 p-4">
                          <p className="text-xs text-slate-400">Ticket Avg Rating</p>
                          <p className="mt-1 font-display text-2xl font-bold text-emerald-300">
                            {analytics.summary.averageTicketRating !== null
                              ? `${analytics.summary.averageTicketRating} / 5`
                              : 'N/A'}
                          </p>
                        </div>
                        <div className="rounded-xl border border-slate-800 bg-obsidian-950/85 p-4">
                          <p className="text-xs text-slate-400">Active Workflows</p>
                          <p className="mt-1 font-display text-2xl font-bold text-violet-300">
                            {analytics.summary.activeWorkflows}
                          </p>
                        </div>
                      </div>

                      {/* Daily Command Activity Bars */}
                      <div className="mt-6">
                        <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                          Daily Command Execution Trend ({periodDays} Days)
                        </p>
                        <div className="mt-3 flex h-32 items-end gap-1.5 rounded-xl border border-slate-800 bg-obsidian-950/90 p-4">
                          {analytics.dailyCommands.map((bucket) => {
                            const pct = Math.max(6, Math.round((bucket.count / maxDailyCount) * 100));
                            return (
                              <div
                                key={bucket.date}
                                className="group flex flex-1 flex-col items-center gap-1"
                                title={`${bucket.date}: ${bucket.count} commands`}
                              >
                                <div
                                  className="w-full rounded-t-md bg-gradient-to-t from-indigo-500/80 to-cyan-400 transition group-hover:brightness-125"
                                  style={{ height: `${pct}%` }}
                                />
                                <span className="hidden font-mono text-[9px] text-slate-500 sm:block">
                                  {bucket.date.slice(5)}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* Commands by Bot */}
                      <div className="mt-6 grid gap-4 md:grid-cols-2">
                        <div className="rounded-xl border border-slate-800 bg-obsidian-950/80 p-4">
                          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                            Usage by Bot Module
                          </p>
                          {analytics.commandsByBot.length === 0 ? (
                            <p className="mt-3 text-xs text-slate-500">
                              No commands recorded in this period yet.
                            </p>
                          ) : (
                            <ul className="mt-3 space-y-2 text-xs">
                              {analytics.commandsByBot.map((row) => (
                                <li key={row.botId} className="flex items-center justify-between">
                                  <span className="font-mono text-cyan-200">{row.botId}</span>
                                  <span className="font-mono font-bold text-white">{row.count}</span>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                        <div className="rounded-xl border border-slate-800 bg-obsidian-950/80 p-4">
                          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                            Moderation Breakdown
                          </p>
                          {analytics.moderationByAction.length === 0 ? (
                            <p className="mt-3 text-xs text-slate-500">
                              No moderation actions logged in this period.
                            </p>
                          ) : (
                            <ul className="mt-3 space-y-2 text-xs">
                              {analytics.moderationByAction.map((row) => (
                                <li key={row.action} className="flex items-center justify-between">
                                  <span className="font-mono text-amber-200">{row.action}</span>
                                  <span className="font-mono font-bold text-white">{row.count}</span>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB 2: ALL 10 BOT MODULES */}
                {activeTab === 'bots' && (
                  <ServerBotConfigPanel
                    guildId={selectedServer.guildId}
                    onClose={() => setActiveTab('analytics')}
                  />
                )}

                {/* TAB 3: DEDICATED SERVER AI SETTINGS + PLAYGROUND */}
                {activeTab === 'ai' && (
                  <div className="mt-6 space-y-6">
                    <form onSubmit={handleSaveAiSettings} className="glass-panel p-6 sm:p-7">
                      <div className="flex items-center gap-2 text-cyan-300">
                        <Sliders className="h-5 w-5" />
                        <h3 className="font-display text-xl font-bold text-white">
                          Server AI Personality &amp; Free-First Policy
                        </h3>
                      </div>
                      <p className="mt-1 text-xs text-slate-400">
                        Configure how CARDOSO AI behaves specifically inside{' '}
                        <strong className="text-white">{selectedServer.name}</strong>.
                      </p>

                      <div className="mt-5 grid gap-4 sm:grid-cols-2">
                        <label className="flex items-center gap-3 rounded-xl border border-slate-800 bg-obsidian-950/85 p-4 text-sm text-slate-200">
                          <input
                            type="checkbox"
                            checked={aiEnabled}
                            onChange={(e) => setAiEnabled(e.target.checked)}
                            className="h-4 w-4 rounded border-slate-700 bg-obsidian-900 text-cyan-400"
                          />
                          <span>Enable CARDOSO AI in this server</span>
                        </label>

                        <label className="flex items-center gap-3 rounded-xl border border-slate-800 bg-obsidian-950/85 p-4 text-sm text-slate-200">
                          <input
                            type="checkbox"
                            checked={aiOllamaFallback}
                            onChange={(e) => setAiOllamaFallback(e.target.checked)}
                            className="h-4 w-4 rounded border-slate-700 bg-obsidian-900 text-cyan-400"
                          />
                          <span>Automatic Local Ollama Fallback</span>
                        </label>

                        <div>
                          <label
                            htmlFor="dash-ai-personality"
                            className="block text-xs font-semibold text-slate-300"
                          >
                            Default AI Personality
                          </label>
                          <select
                            id="dash-ai-personality"
                            value={aiPersonality}
                            onChange={(e) => setAiPersonality(e.target.value as AiPersonalityId)}
                            className="mt-1.5 w-full rounded-xl border border-slate-700 bg-obsidian-950 px-3.5 py-2.5 text-sm text-white focus:border-cyan-400 focus:outline-none"
                          >
                            <option value="helpful-global">Helpful Global (Somali / EN / AR)</option>
                            <option value="community">Community Host (Friendly &amp; Slang-Aware)</option>
                            <option value="formal">Formal &amp; Structured</option>
                            <option value="coder">Developer Mentor</option>
                          </select>
                        </div>

                        <div>
                          <label
                            htmlFor="dash-ai-retention"
                            className="block text-xs font-semibold text-slate-300"
                          >
                            Opt-In Memory Retention (1–90 Days)
                          </label>
                          <input
                            id="dash-ai-retention"
                            type="number"
                            min={1}
                            max={90}
                            value={aiRetentionDays}
                            onChange={(e) => setAiRetentionDays(Number(e.target.value))}
                            className="mt-1.5 w-full rounded-xl border border-slate-700 bg-obsidian-950 px-3.5 py-2.5 text-sm text-white focus:border-cyan-400 focus:outline-none"
                          />
                        </div>
                      </div>

                      <div className="mt-5">
                        <button
                          type="submit"
                          disabled={savingAi}
                          className="btn-primary py-2.5 disabled:opacity-60"
                        >
                          <Save className="h-4 w-4" />
                          <span>{savingAi ? 'Saving AI Settings...' : 'Save Server AI Settings'}</span>
                        </button>
                      </div>
                    </form>

                    <AiEnginePlayground />
                  </div>
                )}

                {/* TAB 4: MODERATION LOGS & SUPPORT TICKETS */}
                {activeTab === 'moderation' && (
                  <div className="mt-6 space-y-6">
                    <section className="glass-panel p-6">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2 text-rose-300">
                          <ShieldAlert className="h-5 w-5" />
                          <h3 className="font-display text-xl font-bold text-white">
                            Moderation Audit Logs
                          </h3>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <select
                            aria-label="Filter moderation logs"
                            value={modFilter}
                            onChange={(e) => setModFilter(e.target.value)}
                            className="rounded-lg border border-slate-700 bg-obsidian-950 px-3 py-1.5 text-xs text-white"
                          >
                            <option value="ALL">All Actions</option>
                            <option value="WARN">WARN</option>
                            <option value="TIMEOUT">TIMEOUT</option>
                            <option value="KICK">KICK</option>
                            <option value="BAN">BAN</option>
                            <option value="ANTI_SPAM">ANTI_SPAM</option>
                            <option value="ANTI_PHISHING">ANTI_PHISHING</option>
                            <option value="ANTI_RAID">ANTI_RAID</option>
                          </select>
                          <button
                            type="button"
                            onClick={handlePurgeLogs}
                            disabled={purging || modLogs.length === 0}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-200 transition hover:bg-rose-500/20 disabled:opacity-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>
                              {purging
                                ? 'Purging...'
                                : confirmPurge
                                  ? 'Confirm Delete Logs'
                                  : 'Purge Logs'}
                            </span>
                          </button>
                        </div>
                      </div>

                      {modLogs.length === 0 ? (
                        <p className="mt-5 text-sm text-slate-400">
                          No moderation logs found for this filter in {selectedServer.name}.
                        </p>
                      ) : (
                        <div className="mt-4 overflow-x-auto">
                          <table className="w-full text-left text-xs">
                            <thead>
                              <tr className="border-b border-slate-800 uppercase text-slate-400">
                                <th className="pb-2.5 pr-3">Action</th>
                                <th className="pb-2.5 pr-3">Target ID</th>
                                <th className="pb-2.5 pr-3">Moderator</th>
                                <th className="pb-2.5 pr-3">Reason</th>
                                <th className="pb-2.5">Date</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-800/70">
                              {modLogs.map((log) => (
                                <tr key={log.id}>
                                  <td className="py-2.5 pr-3 font-mono font-semibold text-amber-300">
                                    {log.action}
                                  </td>
                                  <td className="py-2.5 pr-3 font-mono text-slate-300">
                                    {log.targetDiscordId}
                                  </td>
                                  <td className="py-2.5 pr-3 font-mono text-slate-400">
                                    {log.actorDiscordId}
                                  </td>
                                  <td className="py-2.5 pr-3 text-slate-200">{log.reason}</td>
                                  <td className="py-2.5 font-mono text-slate-500">
                                    {log.createdAt.slice(0, 16).replace('T', ' ')}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </section>

                    <section className="glass-panel p-6">
                      <div className="flex items-center gap-2 text-emerald-300">
                        <Ticket className="h-5 w-5" />
                        <h3 className="font-display text-xl font-bold text-white">
                          Support Tickets ({activity?.tickets.length ?? 0})
                        </h3>
                      </div>
                      {!activity || activity.tickets.length === 0 ? (
                        <p className="mt-4 text-sm text-slate-400">
                          No support tickets opened in this server yet.
                        </p>
                      ) : (
                        <div className="mt-4 space-y-2.5">
                          {activity.tickets.map((tkt) => (
                            <div
                              key={tkt.id}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-obsidian-950/80 p-3.5 text-xs"
                            >
                              <div>
                                <span className="font-mono font-bold text-cyan-300">{tkt.id}</span>{' '}
                                <span className="text-slate-400">({tkt.department})</span> —{' '}
                                <span className="text-white">{tkt.subject}</span>
                              </div>
                              <div className="flex items-center gap-2">
                                {tkt.feedbackRating && (
                                  <span className="font-mono text-amber-300">
                                    ★ {tkt.feedbackRating}/5
                                  </span>
                                )}
                                <span className="rounded-full bg-slate-800 px-2.5 py-0.5 font-mono text-[10px] text-slate-200">
                                  {tkt.status}
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </section>
                  </div>
                )}

                {/* TAB 5: GAMING XP, AUTOMATION WORKFLOWS & VOICE */}
                {activeTab === 'community' && (
                  <div className="mt-6 space-y-6">
                    <div className="grid gap-6 md:grid-cols-2">
                      <section className="glass-panel p-6">
                        <div className="flex items-center gap-2 text-amber-300">
                          <Trophy className="h-5 w-5" />
                          <h3 className="font-display text-lg font-bold text-white">
                            XP Leaderboard
                          </h3>
                        </div>
                        {!activity || activity.leaderboard.length === 0 ? (
                          <p className="mt-4 text-xs text-slate-400">
                            No XP recorded in this server yet.
                          </p>
                        ) : (
                          <ol className="mt-4 space-y-2 text-xs">
                            {activity.leaderboard.map((member, idx) => (
                              <li
                                key={member.discordUserId}
                                className="flex items-center justify-between rounded-lg border border-slate-800 bg-obsidian-950/80 px-3 py-2"
                              >
                                <span className="text-white">
                                  <strong className="text-cyan-300">#{idx + 1}</strong>{' '}
                                  {member.username}
                                </span>
                                <span className="font-mono text-slate-300">
                                  Lv {member.level} · {member.xp} XP
                                </span>
                              </li>
                            ))}
                          </ol>
                        )}
                      </section>

                      <section className="glass-panel p-6">
                        <div className="flex items-center gap-2 text-violet-300">
                          <Workflow className="h-5 w-5" />
                          <h3 className="font-display text-lg font-bold text-white">
                            Scheduled Workflows
                          </h3>
                        </div>
                        {!activity || activity.workflows.length === 0 ? (
                          <p className="mt-4 text-xs text-slate-400">
                            No automation workflows created yet.
                          </p>
                        ) : (
                          <ul className="mt-4 space-y-2 text-xs">
                            {activity.workflows.map((wf) => (
                              <li
                                key={wf.id}
                                className="rounded-lg border border-slate-800 bg-obsidian-950/80 p-3"
                              >
                                <div className="flex items-center justify-between">
                                  <span className="font-mono font-bold text-cyan-300">{wf.id}</span>
                                  <span className="font-mono text-[10px] text-slate-400">
                                    Every {wf.intervalMinutes}m · {wf.enabled ? 'ACTIVE' : 'PAUSED'}
                                  </span>
                                </div>
                                <p className="mt-1 truncate text-slate-300">{wf.message}</p>
                              </li>
                            ))}
                          </ul>
                        )}
                      </section>
                    </div>

                    <VoiceStatusCard />
                  </div>
                )}

                {/* TAB: MODERN MUSIC & QUR'AN STUDIO */}
                {activeTab === 'media' && (
                  <MusicQuranStudio
                    guildId={selectedServer.guildId}
                    guildName={selectedServer.name}
                    initialMusic={mediaMusicCfg}
                    initialQuran={mediaQuranCfg}
                    onSaved={() => void loadOverview(true)}
                  />
                )}

                {/* TAB: MODERN CARDOSO TICKETS STUDIO */}
                {activeTab === 'tickets' && (
                  <TicketsStudioPanel
                    guildId={selectedServer.guildId}
                    guildName={selectedServer.name}
                    onSaved={() => void loadOverview(true)}
                  />
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
