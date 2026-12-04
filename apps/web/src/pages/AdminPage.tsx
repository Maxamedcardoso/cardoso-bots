import {
  Activity,
  AlertCircle,
  Ban,
  Bot,
  CheckCircle2,
  Cpu,
  KeyRound,
  Lock,
  LogOut,
  Mail,
  PlayCircle,
  Power,
  RefreshCw,
  Search,
  Server,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Users,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type {
  AdminEventSeverity,
  AdminLogsResponse,
  AdminOverviewResponse,
  AdminServerSummary,
  AdminSystemDiagnosticsResponse,
  AdminUserSummary,
  ServerBotModuleState,
  UserRole,
} from '@cardoso/shared';
import { useAuth } from '../auth/AuthContext';
import {
  bulkUpdateAdminServerBots,
  fetchAdminLogs,
  fetchAdminOverview,
  fetchAdminServerBots,
  fetchAdminServers,
  fetchAdminSystem,
  fetchAdminUsers,
  leaveAdminServer,
  revokeAdminUserSessions,
  updateAdminServerBot,
  updateAdminServerStatus,
  updateAdminUserRole,
} from '../lib/api';

type AdminTab = 'overview' | 'users' | 'servers' | 'system' | 'logs';
type ServerFilter = 'all' | 'active' | 'suspended';

export function AdminPage() {
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();

  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null);
  const [users, setUsers] = useState<AdminUserSummary[]>([]);
  const [servers, setServers] = useState<AdminServerSummary[]>([]);
  const [system, setSystem] = useState<AdminSystemDiagnosticsResponse | null>(null);
  const [logs, setLogs] = useState<AdminLogsResponse | null>(null);
  const [severityFilter, setSeverityFilter] = useState<AdminEventSeverity | 'all'>('all');

  const [loading, setLoading] = useState(true);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [busyGuildId, setBusyGuildId] = useState<string | null>(null);
  const [serverSearch, setServerSearch] = useState('');
  const [serverFilter, setServerFilter] = useState<ServerFilter>('all');
  const [expandedGuildId, setExpandedGuildId] = useState<string | null>(null);
  const [guildModulesMap, setGuildModulesMap] = useState<Record<string, ServerBotModuleState[]>>({});
  const [loadingGuildModulesId, setLoadingGuildModulesId] = useState<string | null>(null);
  const [suspendPromptGuildId, setSuspendPromptGuildId] = useState<string | null>(null);
  const [suspendReasonInput, setSuspendReasonInput] = useState('');
  const [confirmLeaveGuildId, setConfirmLeaveGuildId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadAllAdminData = useCallback(async (severity: AdminEventSeverity | 'all') => {
    setLoading(true);
    setError(null);
    try {
      const [ov, usr, srv, sys, lg] = await Promise.all([
        fetchAdminOverview(),
        fetchAdminUsers(),
        fetchAdminServers(),
        fetchAdminSystem(),
        fetchAdminLogs(severity),
      ]);
      setOverview(ov);
      setUsers(usr);
      setServers(srv);
      setSystem(sys);
      setLogs(lg);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load administrator telemetry.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!authLoading && !user) {
      navigate('/login', { replace: true });
      return;
    }
    if (user && user.role === 'ADMIN') {
      void loadAllAdminData(severityFilter);
    } else if (!authLoading) {
      setLoading(false);
    }
  }, [authLoading, user, navigate, severityFilter, loadAllAdminData]);

  const handleToggleRole = async (target: AdminUserSummary) => {
    const nextRole: UserRole = target.role === 'ADMIN' ? 'USER' : 'ADMIN';
    setBusyUserId(target.id);
    setError(null);
    setFeedback(null);
    try {
      const res = await updateAdminUserRole(target.id, nextRole);
      setFeedback(res.message);
      await loadAllAdminData(severityFilter);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update user role.');
    } finally {
      setBusyUserId(null);
    }
  };

  const handleRevokeSessions = async (target: AdminUserSummary) => {
    setBusyUserId(target.id);
    setError(null);
    setFeedback(null);
    try {
      const res = await revokeAdminUserSessions(target.id);
      setFeedback(res.message);
      await loadAllAdminData(severityFilter);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to revoke sessions.');
    } finally {
      setBusyUserId(null);
    }
  };

  const handleToggleExpandServerBots = async (guildId: string) => {
    if (expandedGuildId === guildId) {
      setExpandedGuildId(null);
      return;
    }
    setExpandedGuildId(guildId);
    setLoadingGuildModulesId(guildId);
    setError(null);
    try {
      const data = await fetchAdminServerBots(guildId);
      setGuildModulesMap((prev) => ({ ...prev, [guildId]: data.modules }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load server bot modules.');
    } finally {
      setLoadingGuildModulesId(null);
    }
  };

  const handleUpdateServerSuspension = async (
    guildId: string,
    suspended: boolean,
    reason?: string
  ) => {
    setBusyGuildId(guildId);
    setError(null);
    setFeedback(null);
    try {
      const res = await updateAdminServerStatus(guildId, {
        suspended,
        ...(reason?.trim() ? { reason: reason.trim() } : {}),
      });
      setSuspendPromptGuildId(null);
      setSuspendReasonInput('');
      setFeedback(res.message);
      await loadAllAdminData(severityFilter);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update server status.');
    } finally {
      setBusyGuildId(null);
    }
  };

  const handleToggleServerBot = async (guildId: string, botId: string, nextEnabled: boolean) => {
    setBusyGuildId(guildId);
    setError(null);
    setFeedback(null);
    try {
      const res = await updateAdminServerBot(guildId, botId, nextEnabled);
      setGuildModulesMap((prev) => {
        const list = prev[guildId] ?? [];
        return {
          ...prev,
          [guildId]: list.map((m) => (m.bot.id === botId ? res.module : m)),
        };
      });
      setFeedback(res.message);
      await loadAllAdminData(severityFilter);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to toggle bot module.');
    } finally {
      setBusyGuildId(null);
    }
  };

  const handleBulkServerBots = async (guildId: string, enabled: boolean) => {
    setBusyGuildId(guildId);
    setError(null);
    setFeedback(null);
    try {
      const res = await bulkUpdateAdminServerBots(guildId, enabled);
      setGuildModulesMap((prev) => ({ ...prev, [guildId]: res.modules }));
      setFeedback(res.message);
      await loadAllAdminData(severityFilter);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to bulk update server bots.');
    } finally {
      setBusyGuildId(null);
    }
  };

  const handleLeaveServer = async (guildId: string) => {
    setBusyGuildId(guildId);
    setError(null);
    setFeedback(null);
    try {
      const res = await leaveAdminServer(guildId);
      setConfirmLeaveGuildId(null);
      setFeedback(res.message);
      await loadAllAdminData(severityFilter);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to leave Discord server.');
    } finally {
      setBusyGuildId(null);
    }
  };

  if (authLoading || (user?.role === 'ADMIN' && loading && !overview)) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-20 text-center text-slate-400">
        Verifying RBAC administrator clearance...
      </div>
    );
  }

  if (!user) {
    return null;
  }

  // Strict RBAC client guard (always backed server-side by requireRole('ADMIN') -> 403)
  if (user.role !== 'ADMIN') {
    return (
      <div className="mx-auto max-w-2xl px-4 py-20">
        <div className="glass-panel border-rose-500/40 p-8 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-rose-500/40 bg-rose-500/15 text-rose-300">
            <Lock className="h-7 w-7" />
          </div>
          <h1 className="mt-5 font-display text-2xl font-bold text-white">
            Access Denied — Administrator Clearance Required
          </h1>
          <p className="mt-2 text-sm text-slate-400">
            Signed in as <span className="font-mono text-slate-200">{user.email}</span> (Role:{' '}
            <span className="font-mono font-semibold text-amber-300">{user.role}</span>). Standard
            customer accounts are strictly isolated from platform administration.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link to="/dashboard" className="btn-primary">
              <span>Return to Customer Dashboard</span>
            </Link>
            <Link to="/account" className="btn-secondary">
              <span>Account Settings</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const maxBotAdoption = Math.max(
    1,
    ...(overview?.botAdoption.map((b) => b.enabledServersCount) ?? [1])
  );

  const normalizedServerSearch = serverSearch.trim().toLowerCase();
  const filteredServers = servers.filter((srv) => {
    if (serverFilter === 'active' && (!srv.botPresent || srv.suspended)) return false;
    if (serverFilter === 'suspended' && !srv.suspended) return false;
    if (normalizedServerSearch) {
      const hay = [
        srv.name,
        srv.guildId,
        srv.ownerUsername ?? '',
        srv.ownerDiscordId ?? '',
        srv.suspendedReason ?? '',
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(normalizedServerSearch);
    }
    return true;
  });

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-amber-400/40 bg-amber-400/10 px-3 py-1 text-xs font-semibold text-amber-200">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>Phase 7 Admin Control Center · Strict RBAC</span>
          </div>
          <h1 className="mt-3 font-display text-3xl font-bold text-white sm:text-4xl">
            Platform Administration &amp; Monitoring
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Operator: <span className="font-semibold text-white">{user.displayName}</span> (
            <span className="font-mono text-amber-300">{user.email}</span>) · Storage:{' '}
            <span className="font-mono text-cyan-300">{overview?.storageEngine ?? 'loading'}</span>
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => void loadAllAdminData(severityFilter)}
            disabled={loading}
            className="btn-secondary py-2"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh Telemetry</span>
          </button>
          <Link to="/dashboard" className="btn-secondary py-2">
            <span>Customer Dashboard</span>
          </Link>
        </div>
      </div>

      {/* Global Platform KPI Strip */}
      {overview && (
        <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
          {[
            { label: 'Total Users', value: overview.totals.usersCount, accent: 'text-cyan-300' },
            { label: 'Admins', value: overview.totals.adminUsersCount, accent: 'text-amber-300' },
            { label: 'Active Sessions', value: overview.totals.activeSessionsCount, accent: 'text-emerald-300' },
            { label: 'Discord Servers', value: overview.totals.serversCount, accent: 'text-sky-300' },
            { label: 'Enabled Bots', value: overview.totals.enabledBotsTotal, accent: 'text-violet-300' },
            { label: 'Support Inquiries', value: overview.totals.supportInquiriesCount, accent: 'text-rose-300' },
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

      {/* Tabs */}
      <div
        className="mt-8 flex flex-wrap gap-2"
        role="tablist"
        aria-label="Admin dashboard sections"
      >
        {(
          [
            { id: 'overview', label: 'Platform Overview', icon: Activity },
            { id: 'users', label: `Users & RBAC (${users.length})`, icon: Users },
            { id: 'servers', label: `Servers & Bots (${servers.length})`, icon: Server },
            { id: 'system', label: 'AI, Voice & System Health', icon: Cpu },
            { id: 'logs', label: 'Security & Support Logs', icon: ShieldAlert },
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
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition ${
                activeTab === tab.id
                  ? 'bg-amber-400 text-obsidian-950'
                  : 'border border-slate-800 bg-obsidian-950 text-slate-300 hover:border-amber-400/45 hover:text-white'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: PLATFORM OVERVIEW */}
      {activeTab === 'overview' && overview && (
        <div className="mt-6 grid gap-6 lg:grid-cols-12">
          <section className="glass-panel p-6 lg:col-span-8">
            <div className="flex items-center gap-2 text-cyan-300">
              <Bot className="h-5 w-5" />
              <h2 className="font-display text-xl font-bold text-white">
                11-Bot Ecosystem Adoption Across Connected Servers
              </h2>
            </div>
            <div className="mt-5 space-y-3">
              {overview.botAdoption.map((item) => {
                const pct = Math.max(
                  4,
                  Math.round((item.enabledServersCount / maxBotAdoption) * 100)
                );
                return (
                  <div key={item.botId} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-white">
                        {item.name}{' '}
                        <span className="font-normal text-slate-400">· {item.categoryLabel}</span>
                      </span>
                      <span className="font-mono text-cyan-300">
                        {item.enabledServersCount} server(s)
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-obsidian-950">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-indigo-500"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="glass-panel space-y-4 p-6 lg:col-span-4">
            <h2 className="font-display text-xl font-bold text-white">Operations Summary</h2>
            <div className="space-y-2.5 text-sm">
              <div className="flex justify-between rounded-xl border border-slate-800 bg-obsidian-950/80 px-3.5 py-2.5">
                <span className="text-slate-400">Commands (30d)</span>
                <span className="font-mono font-bold text-cyan-300">
                  {overview.totals.commands30dTotal}
                </span>
              </div>
              <div className="flex justify-between rounded-xl border border-slate-800 bg-obsidian-950/80 px-3.5 py-2.5">
                <span className="text-slate-400">Moderation Logs</span>
                <span className="font-mono font-bold text-amber-300">
                  {overview.totals.moderationActionsTotal}
                </span>
              </div>
              <div className="flex justify-between rounded-xl border border-slate-800 bg-obsidian-950/80 px-3.5 py-2.5">
                <span className="text-slate-400">Open Tickets</span>
                <span className="font-mono font-bold text-violet-300">
                  {overview.totals.openTicketsTotal}
                </span>
              </div>
              <div className="flex justify-between rounded-xl border border-slate-800 bg-obsidian-950/80 px-3.5 py-2.5">
                <span className="text-slate-400">Bot Present Servers</span>
                <span className="font-mono font-bold text-emerald-300">
                  {overview.totals.botPresentServersCount} / {overview.totals.serversCount}
                </span>
              </div>
              <div className="flex justify-between rounded-xl border border-slate-800 bg-obsidian-950/80 px-3.5 py-2.5">
                <span className="text-slate-400">Suspended Servers</span>
                <span
                  className={`font-mono font-bold ${
                    (overview.totals.suspendedServersCount ?? 0) > 0
                      ? 'text-rose-300'
                      : 'text-slate-300'
                  }`}
                >
                  {overview.totals.suspendedServersCount ?? 0}
                </span>
              </div>
              <div className="flex justify-between rounded-xl border border-slate-800 bg-obsidian-950/80 px-3.5 py-2.5">
                <span className="text-slate-400">Security/Error Events</span>
                <span className="font-mono font-bold text-rose-300">
                  {overview.totals.securityEventsCount}
                </span>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: USERS & RBAC MANAGEMENT */}
      {activeTab === 'users' && (
        <section className="glass-panel mt-6 p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-xl font-bold text-white">
                Platform Accounts &amp; Role Management (RBAC)
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                Password hashes and encrypted Discord tokens are strictly excluded from all admin
                responses. At least one ADMIN account must remain active at all times.
              </p>
            </div>
          </div>

          <div className="mt-5 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 uppercase text-slate-400">
                  <th className="pb-3 pr-3">User</th>
                  <th className="pb-3 pr-3">Role</th>
                  <th className="pb-3 pr-3">Discord</th>
                  <th className="pb-3 pr-3">Servers</th>
                  <th className="pb-3 pr-3">Sessions</th>
                  <th className="pb-3">Admin Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="py-3 pr-3">
                      <p className="font-semibold text-white">{u.displayName}</p>
                      <p className="font-mono text-[11px] text-slate-400">{u.email}</p>
                    </td>
                    <td className="py-3 pr-3">
                      <span
                        className={`rounded-full px-2.5 py-0.5 font-mono text-[11px] font-bold ${
                          u.role === 'ADMIN'
                            ? 'border border-amber-400/50 bg-amber-400/15 text-amber-200'
                            : 'border border-slate-700 bg-obsidian-950 text-slate-300'
                        }`}
                      >
                        {u.role}
                      </span>
                    </td>
                    <td className="py-3 pr-3 text-slate-300">
                      {u.discordConnected ? u.discordUsername ?? 'Connected' : 'Not linked'}
                    </td>
                    <td className="py-3 pr-3 font-mono text-cyan-300">{u.connectedServersCount}</td>
                    <td className="py-3 pr-3 font-mono text-emerald-300">
                      {u.activeSessionsCount}
                    </td>
                    <td className="py-3">
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={busyUserId === u.id}
                          onClick={() => void handleToggleRole(u)}
                          className="rounded-lg border border-cyan-400/40 bg-cyan-400/10 px-2.5 py-1 text-[11px] font-semibold text-cyan-200 transition hover:bg-cyan-400/20 disabled:opacity-50"
                        >
                          {u.role === 'ADMIN' ? 'Demote to USER' : 'Promote to ADMIN'}
                        </button>
                        <button
                          type="button"
                          disabled={busyUserId === u.id || u.activeSessionsCount === 0}
                          onClick={() => void handleRevokeSessions(u)}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/10 px-2.5 py-1 text-[11px] font-semibold text-rose-200 transition hover:bg-rose-500/20 disabled:opacity-40"
                        >
                          <KeyRound className="h-3 w-3" />
                          <span>Revoke Sessions</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB 3: SERVERS & 11-BOT FLEET CONTROL */}
      {activeTab === 'servers' && (
        <section className="glass-panel mt-6 p-6">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
            <div>
              <h2 className="font-display text-xl font-bold text-white">
                Connected Discord Server Fleet &amp; Remote Controls
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                Track every server that added CARDOSO BOTS, view its owner, toggle any of the 11
                bots, suspend/re-open access immediately, or remove the bot remotely.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  aria-label="Search Discord servers"
                  value={serverSearch}
                  onChange={(e) => setServerSearch(e.target.value)}
                  placeholder="Search server, ID, or owner..."
                  className="w-56 rounded-xl border border-slate-700 bg-obsidian-950 py-1.5 pl-8 pr-3 text-xs text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                />
              </div>

              {(
                [
                  { id: 'all', label: `All (${servers.length})` },
                  {
                    id: 'active',
                    label: `Active (${servers.filter((s) => s.botPresent && !s.suspended).length})`,
                  },
                  {
                    id: 'suspended',
                    label: `Suspended (${servers.filter((s) => s.suspended).length})`,
                  },
                ] as const
              ).map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setServerFilter(pill.id)}
                  className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition ${
                    serverFilter === pill.id
                      ? 'bg-amber-400 text-obsidian-950'
                      : 'border border-slate-800 bg-obsidian-950 text-slate-300 hover:border-amber-400/40'
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>
          </div>

          {filteredServers.length === 0 ? (
            <p className="mt-6 text-sm text-slate-400">
              {servers.length === 0
                ? 'No Discord servers synced or joined yet.'
                : 'No servers match your current search or filter.'}
            </p>
          ) : (
            <div className="mt-5 space-y-4">
              {filteredServers.map((srv) => {
                const isBusy = busyGuildId === srv.guildId;
                const isExpanded = expandedGuildId === srv.guildId;
                const modules = guildModulesMap[srv.guildId] ?? [];
                const totalBots = srv.totalBotsCount ?? 11;

                return (
                  <div
                    key={srv.guildId}
                    className={`rounded-2xl border p-4 transition ${
                      srv.suspended
                        ? 'border-rose-500/45 bg-rose-950/15'
                        : 'border-slate-800 bg-obsidian-950/75'
                    }`}
                  >
                    <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                      {/* Left: Server Identity + Owner + Dates */}
                      <div className="flex items-start gap-3.5">
                        {srv.iconUrl ? (
                          <img
                            src={srv.iconUrl}
                            alt={srv.name}
                            className="h-11 w-11 shrink-0 rounded-xl border border-slate-700 object-cover"
                          />
                        ) : (
                          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-700 bg-obsidian-900 font-display text-sm font-bold text-cyan-300">
                            {srv.name.slice(0, 2).toUpperCase()}
                          </div>
                        )}

                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="truncate font-display text-base font-bold text-white">
                              {srv.name}
                            </h3>
                            <span
                              className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] font-semibold ${
                                srv.botPresent
                                  ? 'bg-emerald-500/15 text-emerald-300'
                                  : 'bg-slate-800 text-slate-400'
                              }`}
                            >
                              {srv.botPresent ? 'Bot Active' : 'Not in Server'}
                            </span>
                            {srv.suspended ? (
                              <span className="rounded-full border border-rose-500/50 bg-rose-500/20 px-2.5 py-0.5 font-mono text-[10px] font-bold text-rose-200">
                                SUSPENDED
                              </span>
                            ) : (
                              <span className="rounded-full border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-cyan-200">
                                SERVICE OPEN
                              </span>
                            )}
                          </div>

                          <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-400">
                            <span className="font-mono">ID: {srv.guildId}</span>
                            <span>
                              Owner:{' '}
                              <span className="font-semibold text-slate-200">
                                {srv.ownerUsername ?? srv.ownerDiscordId ?? 'Pending bot sync'}
                              </span>
                            </span>
                            <span>
                              Members:{' '}
                              <span className="font-mono text-slate-200">
                                {srv.memberCount ?? '—'}
                              </span>
                            </span>
                            {srv.joinedAt && (
                              <span>
                                Joined:{' '}
                                <span className="font-mono text-slate-300">
                                  {srv.joinedAt.slice(0, 10)}
                                </span>
                              </span>
                            )}
                          </div>

                          {srv.suspended && (
                            <p className="mt-1.5 text-xs text-rose-300">
                              ⛔ Suspended{srv.suspendedReason ? `: ${srv.suspendedReason}` : ''}{' '}
                              {srv.suspendedAt ? `(${srv.suspendedAt.slice(0, 10)})` : ''}
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Right: Telemetry + Action Controls */}
                      <div className="flex flex-col items-start gap-3 lg:items-end">
                        <div className="flex flex-wrap gap-3 text-[11px]">
                          <span className="rounded-lg border border-slate-800 bg-obsidian-900/90 px-2.5 py-1 font-mono text-cyan-300">
                            Bots: {srv.enabledBotsCount}/{totalBots}
                          </span>
                          <span className="rounded-lg border border-slate-800 bg-obsidian-900/90 px-2.5 py-1 font-mono text-sky-300">
                            Cmds 30d: {srv.commands30d}
                          </span>
                          <span className="rounded-lg border border-slate-800 bg-obsidian-900/90 px-2.5 py-1 font-mono text-amber-300">
                            Mod: {srv.moderationActions}
                          </span>
                          <span className="rounded-lg border border-slate-800 bg-obsidian-900/90 px-2.5 py-1 font-mono text-violet-300">
                            Tickets: {srv.openTickets}
                          </span>
                        </div>

                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleToggleExpandServerBots(srv.guildId)}
                            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[11px] font-semibold transition disabled:opacity-50 ${
                              isExpanded
                                ? 'border-cyan-400 bg-cyan-400/20 text-cyan-100'
                                : 'border-cyan-400/40 bg-cyan-400/10 text-cyan-200 hover:bg-cyan-400/20'
                            }`}
                          >
                            <SlidersHorizontal className="h-3.5 w-3.5" />
                            <span>{isExpanded ? 'Hide Bots' : `Manage Bots (${totalBots})`}</span>
                          </button>

                          {srv.suspended ? (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleUpdateServerSuspension(srv.guildId, false)}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/50 bg-emerald-500/15 px-3 py-1.5 text-[11px] font-semibold text-emerald-200 transition hover:bg-emerald-500/25 disabled:opacity-50"
                            >
                              <PlayCircle className="h-3.5 w-3.5" />
                              <span>Re-open Server</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => {
                                setSuspendPromptGuildId(
                                  suspendPromptGuildId === srv.guildId ? null : srv.guildId
                                );
                                setSuspendReasonInput('');
                              }}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/45 bg-rose-500/10 px-3 py-1.5 text-[11px] font-semibold text-rose-200 transition hover:bg-rose-500/20 disabled:opacity-50"
                            >
                              <Ban className="h-3.5 w-3.5" />
                              <span>Suspend Server</span>
                            </button>
                          )}

                          {srv.botPresent &&
                            (confirmLeaveGuildId === srv.guildId ? (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void handleLeaveServer(srv.guildId)}
                                  className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1.5 text-[11px] font-bold text-white transition hover:bg-rose-500 disabled:opacity-50"
                                >
                                  <LogOut className="h-3.5 w-3.5" />
                                  <span>Confirm Leave</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmLeaveGuildId(null)}
                                  className="rounded-lg border border-slate-700 px-2 py-1.5 text-[11px] text-slate-300 hover:text-white"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => setConfirmLeaveGuildId(srv.guildId)}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-obsidian-900 px-2.5 py-1.5 text-[11px] font-semibold text-slate-300 transition hover:border-rose-500/50 hover:text-rose-200 disabled:opacity-50"
                              >
                                <LogOut className="h-3.5 w-3.5" />
                                <span>Leave Server</span>
                              </button>
                            ))}
                        </div>
                      </div>
                    </div>

                    {/* Inline Suspend Reason Confirmation Bar */}
                    {suspendPromptGuildId === srv.guildId && !srv.suspended && (
                      <div className="mt-4 flex flex-col gap-2 rounded-xl border border-rose-500/40 bg-obsidian-900/90 p-3 sm:flex-row sm:items-center">
                        <input
                          type="text"
                          aria-label={`Suspension reason for ${srv.name}`}
                          value={suspendReasonInput}
                          onChange={(e) => setSuspendReasonInput(e.target.value)}
                          placeholder="Optional reason (e.g. Spam / Billing / Admin review)..."
                          maxLength={240}
                          className="flex-1 rounded-lg border border-slate-700 bg-obsidian-950 px-3 py-1.5 text-xs text-white placeholder:text-slate-500 focus:border-rose-400 focus:outline-none"
                        />
                        <div className="flex gap-2">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              void handleUpdateServerSuspension(
                                srv.guildId,
                                true,
                                suspendReasonInput
                              )
                            }
                            className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-rose-500 disabled:opacity-50"
                          >
                            Confirm Suspend
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setSuspendPromptGuildId(null);
                              setSuspendReasonInput('');
                            }}
                            className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300 hover:text-white"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Inline 11-Bot Per-Server Control Drawer */}
                    {isExpanded && (
                      <div className="mt-4 border-t border-slate-800 pt-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-xs font-semibold text-cyan-200">
                            Individual Bot Modules for {srv.name}
                          </p>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              disabled={isBusy || loadingGuildModulesId === srv.guildId}
                              onClick={() => void handleBulkServerBots(srv.guildId, true)}
                              className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/40 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/20 disabled:opacity-50"
                            >
                              <Power className="h-3 w-3" />
                              <span>Enable All ({totalBots})</span>
                            </button>
                            <button
                              type="button"
                              disabled={isBusy || loadingGuildModulesId === srv.guildId}
                              onClick={() => void handleBulkServerBots(srv.guildId, false)}
                              className="inline-flex items-center gap-1 rounded-lg border border-rose-400/40 bg-rose-500/10 px-2.5 py-1 text-[11px] font-semibold text-rose-200 hover:bg-rose-500/20 disabled:opacity-50"
                            >
                              <Power className="h-3 w-3" />
                              <span>Disable All</span>
                            </button>
                          </div>
                        </div>

                        {loadingGuildModulesId === srv.guildId ? (
                          <p className="mt-3 text-xs text-slate-400">
                            Loading bot modules for this server...
                          </p>
                        ) : (
                          <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                            {modules.map((mod) => (
                              <div
                                key={mod.bot.id}
                                className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-obsidian-900/80 px-3 py-2.5"
                              >
                                <div className="min-w-0">
                                  <p className="truncate text-xs font-semibold text-white">
                                    {mod.bot.name}
                                  </p>
                                  <p className="truncate text-[10px] text-slate-400">
                                    {mod.bot.categoryLabel}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  aria-label={`Toggle ${mod.bot.name} for ${srv.name}`}
                                  onClick={() =>
                                    void handleToggleServerBot(
                                      srv.guildId,
                                      mod.bot.id,
                                      !mod.enabled
                                    )
                                  }
                                  className={`shrink-0 rounded-full px-2.5 py-1 font-mono text-[10px] font-bold transition disabled:opacity-50 ${
                                    mod.enabled
                                      ? 'border border-emerald-400/50 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30'
                                      : 'border border-slate-700 bg-obsidian-950 text-slate-400 hover:border-slate-500 hover:text-white'
                                  }`}
                                >
                                  {mod.enabled ? 'ON' : 'OFF'}
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* TAB 4: AI, VOICE & SYSTEM HEALTH */}
      {activeTab === 'system' && system && (
        <div className="mt-6 space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="glass-panel p-4">
              <p className="text-xs text-slate-400">Runtime &amp; OS</p>
              <p className="mt-1 font-mono text-base font-bold text-white">
                {system.nodeVersion} · {system.platform}
              </p>
            </div>
            <div className="glass-panel p-4">
              <p className="text-xs text-slate-400">API RAM Usage (8GB Friendly)</p>
              <p className="mt-1 font-mono text-base font-bold text-emerald-300">
                {system.memoryMb.rss} MB RSS · {system.memoryMb.heapUsed} MB Heap
              </p>
            </div>
            <div className="glass-panel p-4">
              <p className="text-xs text-slate-400">API Uptime</p>
              <p className="mt-1 font-mono text-base font-bold text-cyan-300">
                {system.uptimeSeconds}s
              </p>
            </div>
            <div className="glass-panel p-4">
              <p className="text-xs text-slate-400">Env Readiness</p>
              <p className="mt-1 font-mono text-xs text-slate-200">
                OAuth: {system.discordOAuthConfigured ? 'ON' : 'OFF'} · Bot:{' '}
                {system.discordBotTokenConfigured ? 'ON' : 'OFF'} · Admins:{' '}
                {system.adminEmailsConfiguredCount}
              </p>
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <section className="glass-panel p-6">
              <h2 className="font-display text-lg font-bold text-white">
                Free-First Central AI Providers
              </h2>
              <p className="mt-1 text-xs text-emerald-300">{system.aiStatus.freeFirstNotice}</p>
              <div className="mt-4 space-y-3">
                {system.aiStatus.providers.map((p) => (
                  <div
                    key={p.name}
                    className="rounded-xl border border-slate-800 bg-obsidian-950/85 p-3.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-bold text-white">{p.name}</span>
                      <span
                        className={`rounded-full px-2 py-0.5 font-mono text-[10px] ${
                          p.configured && p.reachable
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : p.configured
                              ? 'bg-amber-500/15 text-amber-200'
                              : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        {p.configured && p.reachable
                          ? 'READY'
                          : p.configured
                            ? 'CONFIGURED'
                            : 'NOT SET'}
                      </span>
                    </div>
                    <p className="mt-1 font-mono text-[11px] text-cyan-300">Model: {p.model}</p>
                    <p className="mt-1 text-slate-400">{p.note}</p>
                  </div>
                ))}
              </div>
            </section>

            <section className="glass-panel p-6">
              <h2 className="font-display text-lg font-bold text-white">
                Voice AI Toolchain &amp; Background Jobs
              </h2>
              <div className="mt-4 space-y-2.5">
                {system.voiceStatus.binaries.map((bin) => (
                  <div
                    key={bin.name}
                    className="flex items-center justify-between rounded-xl border border-slate-800 bg-obsidian-950/85 px-3.5 py-2.5 text-xs"
                  >
                    <span className="font-mono font-semibold text-white">{bin.name}</span>
                    <span
                      className={
                        bin.available
                          ? 'font-mono text-emerald-300'
                          : 'font-mono text-slate-400'
                      }
                    >
                      {bin.available ? 'Installed' : 'Not in PATH'}
                    </span>
                  </div>
                ))}
              </div>

              <h3 className="mt-6 text-xs font-semibold uppercase tracking-wider text-slate-400">
                Registered Background Jobs ({system.jobs.length})
              </h3>
              <div className="mt-2.5 space-y-2">
                {system.jobs.map((job) => (
                  <div
                    key={job.name}
                    className="flex items-center justify-between rounded-xl border border-slate-800 bg-obsidian-950/85 px-3.5 py-2 text-xs"
                  >
                    <span className="font-mono text-cyan-200">{job.name}</span>
                    <span className="font-mono text-slate-400">
                      runs: {job.runCount} · {job.lastStatus}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* TAB 5: SECURITY AUDIT LOGS & SUPPORT INBOX */}
      {activeTab === 'logs' && logs && (
        <div className="mt-6 space-y-6">
          <section className="glass-panel p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-bold text-white">
                  Redacted Security, RBAC &amp; System Error Events
                </h2>
                <p className="mt-1 text-xs text-slate-400">
                  Sensitive tokens, passwords, and API keys are stripped automatically before
                  storage.
                </p>
              </div>
              <select
                aria-label="Filter security logs by severity"
                value={severityFilter}
                onChange={(e) => setSeverityFilter(e.target.value as AdminEventSeverity | 'all')}
                className="rounded-lg border border-slate-700 bg-obsidian-950 px-3 py-1.5 text-xs text-white"
              >
                <option value="all">All Severities</option>
                <option value="security">SECURITY</option>
                <option value="error">ERROR</option>
                <option value="warn">WARN</option>
                <option value="info">INFO</option>
              </select>
            </div>

            {logs.auditEvents.length === 0 ? (
              <p className="mt-4 text-sm text-slate-400">
                No audit events recorded for this filter yet.
              </p>
            ) : (
              <div className="mt-4 space-y-2">
                {logs.auditEvents.map((ev) => (
                  <div
                    key={ev.id}
                    className="flex flex-wrap items-start justify-between gap-2 rounded-xl border border-slate-800 bg-obsidian-950/85 p-3.5 text-xs"
                  >
                    <div>
                      <span
                        className={`mr-2 rounded-full px-2 py-0.5 font-mono text-[10px] font-bold uppercase ${
                          ev.severity === 'error'
                            ? 'bg-rose-500/20 text-rose-300'
                            : ev.severity === 'security'
                              ? 'bg-amber-500/20 text-amber-200'
                              : 'bg-cyan-500/15 text-cyan-200'
                        }`}
                      >
                        {ev.severity}
                      </span>
                      <span className="font-mono font-semibold text-white">{ev.action}</span>
                      <p className="mt-1 text-slate-300">{ev.message}</p>
                    </div>
                    <span className="font-mono text-[11px] text-slate-500">
                      {ev.createdAt.slice(0, 19).replace('T', ' ')}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="glass-panel p-6">
            <div className="flex items-center gap-2 text-cyan-300">
              <Mail className="h-5 w-5" />
              <h2 className="font-display text-xl font-bold text-white">
                Customer Support Inquiries Inbox ({logs.supportInquiries.length})
              </h2>
            </div>

            {logs.supportInquiries.length === 0 ? (
              <p className="mt-4 text-sm text-slate-400">
                No inquiries submitted via /contact yet.
              </p>
            ) : (
              <div className="mt-4 space-y-3">
                {logs.supportInquiries.map((inq) => (
                  <div
                    key={inq.referenceId}
                    className="rounded-xl border border-slate-800 bg-obsidian-950/85 p-4 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-mono font-bold text-cyan-300">{inq.referenceId}</span>{' '}
                        · <span className="font-semibold text-white">{inq.name}</span> (
                        <span className="text-slate-400">{inq.email}</span>)
                      </div>
                      <span className="rounded-full bg-slate-800 px-2.5 py-0.5 font-mono text-[10px] uppercase text-slate-200">
                        {inq.topic} · {inq.serverSize}
                      </span>
                    </div>
                    <p className="mt-2 leading-relaxed text-slate-300">{inq.message}</p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
