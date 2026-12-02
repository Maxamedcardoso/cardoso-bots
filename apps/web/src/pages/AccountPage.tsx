import {
  Activity,
  AlertCircle,
  CheckCircle2,
  Database,
  KeyRound,
  LogOut,
  RefreshCw,
  Server,
  Shield,
  ShieldAlert,
  Sliders,
  Trash2,
  Unlink,
  UserCheck,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import type {
  ActiveSessionInfo,
  ConnectedGuild,
  PlatformEngineStatusResponse,
} from '@cardoso/shared';
import { useAuth } from '../auth/AuthContext';
import { AiEnginePlayground } from '../components/AiEnginePlayground';
import { CodeBlock } from '../components/CodeBlock';
import { ServerBotConfigPanel } from '../components/ServerBotConfigPanel';
import { VoiceStatusCard } from '../components/VoiceStatusCard';
import {
  disconnectDiscordAccount,
  fetchActiveSessions,
  fetchConnectedServers,
  fetchPlatformEngineStatus,
  logoutAllSessions,
  syncConnectedServers,
} from '../lib/api';

export function AccountPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const {
    user,
    loading,
    discordOAuthConfigured,
    discordRedirectUri,
    sessionExpiresAt,
    setAuthenticatedUser,
    signOut,
  } = useAuth();

  const [guilds, setGuilds] = useState<ConnectedGuild[]>([]);
  const [discordConnected, setDiscordConnected] = useState(false);
  const [syncedAt, setSyncedAt] = useState<string | null>(null);
  const [sessions, setSessions] = useState<ActiveSessionInfo[]>([]);
  const [engineStatus, setEngineStatus] = useState<PlatformEngineStatusResponse | null>(null);
  const [selectedGuildId, setSelectedGuildId] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(
    searchParams.get('discord') === 'connected'
      ? 'Discord account linked and manageable servers synced successfully.'
      : null
  );
  const [error, setError] = useState<string | null>(
    searchParams.get('oauth_error') === 'discord_already_linked'
      ? 'That Discord account is already linked to another CARDOSO account.'
      : null
  );

  const loadAccountData = useCallback(async () => {
    try {
      const [serverData, sessionData, engine] = await Promise.all([
        fetchConnectedServers(),
        fetchActiveSessions(),
        fetchPlatformEngineStatus(),
      ]);
      setGuilds(serverData.guilds);
      setDiscordConnected(serverData.discordConnected);
      setSyncedAt(serverData.syncedAt);
      setSessions(sessionData);
      setEngineStatus(engine);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load account details.');
    }
  }, []);

  useEffect(() => {
    if (!loading && !user) {
      navigate('/login', { replace: true });
      return;
    }
    if (user) {
      void loadAccountData();
    }
  }, [loading, user, navigate, loadAccountData]);

  const handleSyncServers = async () => {
    setBusyAction('sync');
    setError(null);
    setFeedback(null);
    try {
      const result = await syncConnectedServers();
      setGuilds(result.guilds);
      setDiscordConnected(result.discordConnected);
      setSyncedAt(result.syncedAt);
      setFeedback(`Synced ${result.guilds.length} manageable Discord server(s).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to sync servers from Discord.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleDisconnectDiscord = async () => {
    setBusyAction('disconnect');
    setError(null);
    setFeedback(null);
    try {
      const updatedUser = await disconnectDiscordAccount();
      setAuthenticatedUser(updatedUser, sessionExpiresAt);
      setDiscordConnected(false);
      setGuilds([]);
      setSyncedAt(null);
      setFeedback('Discord account disconnected and synced server cache cleared.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to disconnect Discord account.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleSignOut = async () => {
    setBusyAction('logout');
    await signOut();
    navigate('/login', { replace: true });
  };

  const handleRevokeAll = async () => {
    setBusyAction('logout-all');
    try {
      await logoutAllSessions();
      setAuthenticatedUser(null, null);
      navigate('/login', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to revoke all sessions.');
      setBusyAction(null);
    }
  };

  if (loading || !user) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-20 text-center text-slate-400">
        Verifying your secure session...
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-cyan-400">
            Phase 2 Authenticated Workspace
          </p>
          <h1 className="mt-1 font-display text-3xl font-bold text-white sm:text-4xl">
            Account & Connected Discord Servers
          </h1>
          <p className="mt-2 text-sm text-slate-400">
            Strict tenant isolation active — only servers where you hold verified Owner,
            Administrator, or Manage Server rights are visible here.
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={handleSignOut}
            disabled={busyAction !== null}
            className="btn-secondary py-2.5"
          >
            <LogOut className="h-4 w-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className="mt-6 flex items-center gap-2 rounded-xl border border-emerald-400/45 bg-emerald-500/10 p-4 text-sm text-emerald-200"
        >
          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400" />
          <span>{feedback}</span>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="mt-6 flex items-center gap-2 rounded-xl border border-rose-400/45 bg-rose-500/10 p-4 text-sm text-rose-200"
        >
          <AlertCircle className="h-5 w-5 shrink-0 text-rose-400" />
          <span>{error}</span>
        </div>
      )}

      <div className="mt-8 grid gap-8 lg:grid-cols-12">
        {/* Left Column: Profile & Sessions */}
        <div className="space-y-6 lg:col-span-5">
          <section className="glass-panel p-6">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-400/25 to-indigo-500/25 text-cyan-300 ring-1 ring-cyan-400/35">
                  <UserCheck className="h-6 w-6" />
                </div>
                <div>
                  <h2 className="font-display text-lg font-bold text-white">{user.displayName}</h2>
                  <p className="text-xs text-slate-400">{user.email}</p>
                </div>
              </div>
              <span
                className={`rounded-full px-2.5 py-1 font-mono text-[11px] font-semibold ${
                  user.role === 'ADMIN'
                    ? 'bg-violet-500/20 text-violet-200 ring-1 ring-violet-400/40'
                    : 'bg-cyan-500/15 text-cyan-200 ring-1 ring-cyan-400/35'
                }`}
              >
                {user.role}
              </span>
            </div>

            <dl className="mt-5 grid grid-cols-2 gap-3 rounded-xl border border-slate-800 bg-obsidian-950/85 p-4 text-xs">
              <div>
                <dt className="text-slate-500">Account ID</dt>
                <dd className="mt-1 truncate font-mono text-slate-300">{user.id}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Active Sessions</dt>
                <dd className="mt-1 font-mono text-emerald-300">{sessions.length} active</dd>
              </div>
              <div className="col-span-2">
                <dt className="text-slate-500">Current Session Expires</dt>
                <dd className="mt-1 font-mono text-slate-300">
                  {sessionExpiresAt ? new Date(sessionExpiresAt).toLocaleString() : 'Active'}
                </dd>
              </div>
            </dl>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-4">
              <span className="inline-flex items-center gap-1.5 text-xs text-slate-400">
                <Shield className="h-3.5 w-3.5 text-emerald-400" />
                HttpOnly Cookie Protected
              </span>
              <button
                type="button"
                onClick={handleRevokeAll}
                disabled={busyAction !== null}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-200 transition hover:bg-rose-500/20"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Revoke All Sessions</span>
              </button>
            </div>
          </section>

          {/* Discord Link Status Card */}
          <section className="glass-panel p-6">
            <div className="flex items-center gap-2 text-indigo-300">
              <KeyRound className="h-5 w-5" />
              <h2 className="font-display text-lg font-bold text-white">Discord Account Link</h2>
            </div>

            {user.discordAccount ? (
              <div className="mt-4">
                <div className="flex items-center gap-3.5 rounded-xl border border-indigo-400/35 bg-indigo-500/10 p-4">
                  {user.discordAccount.avatarUrl ? (
                    <img
                      src={user.discordAccount.avatarUrl}
                      alt={user.discordAccount.username}
                      className="h-12 w-12 rounded-full border border-indigo-400/50"
                    />
                  ) : (
                    <div className="flex h-12 w-12 items-center justify-center rounded-full bg-indigo-500/30 font-display text-lg font-bold text-white">
                      {user.discordAccount.username.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="truncate font-display text-base font-bold text-white">
                      {user.discordAccount.globalName || user.discordAccount.username}
                    </p>
                    <p className="truncate font-mono text-xs text-indigo-200">
                      @{user.discordAccount.username} · ID {user.discordAccount.discordId}
                    </p>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={handleSyncServers}
                    disabled={busyAction !== null}
                    className="btn-primary flex-1 py-2.5"
                  >
                    <RefreshCw
                      className={`h-4 w-4 ${busyAction === 'sync' ? 'animate-spin' : ''}`}
                    />
                    <span>{busyAction === 'sync' ? 'Syncing...' : 'Sync Servers'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDisconnectDiscord}
                    disabled={busyAction !== null}
                    className="btn-secondary py-2.5 text-rose-200 hover:border-rose-400/50"
                  >
                    <Unlink className="h-4 w-4" />
                    <span>Disconnect</span>
                  </button>
                </div>
              </div>
            ) : discordOAuthConfigured ? (
              <div className="mt-4">
                <p className="text-sm text-slate-300">
                  Link your Discord account to discover and manage your Discord servers with
                  CARDOSO BOTS.
                </p>
                <a
                  href="/api/auth/discord?redirectTo=/account"
                  className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-500 px-5 py-3 text-sm font-semibold text-white transition hover:bg-indigo-400"
                >
                  <KeyRound className="h-4 w-4" />
                  <span>Connect Discord Account</span>
                </a>
              </div>
            ) : (
              <div className="mt-4 space-y-3">
                <p className="text-xs leading-relaxed text-slate-300">
                  Your CARDOSO account is signed in! To enable live Discord OAuth2 server syncing,
                  add your free Discord Developer App credentials to{' '}
                  <code className="font-mono text-cyan-300">.env</code> and restart the API:
                </p>
                <CodeBlock
                  title="Discord OAuth2 Setup (.env)"
                  code={`DISCORD_CLIENT_ID=your_client_id\nDISCORD_CLIENT_SECRET=your_client_secret\nDISCORD_REDIRECT_URI=${discordRedirectUri}`}
                />
              </div>
            )}
          </section>
        </div>

        {/* Right Column: Connected Discord Servers */}
        <section className="glass-panel p-6 sm:p-8 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Server className="h-5 w-5 text-cyan-400" />
              <h2 className="font-display text-xl font-bold text-white">
                Connected Discord Servers
              </h2>
            </div>
            {syncedAt && (
              <span className="font-mono text-[11px] text-slate-400">
                Last synced: {new Date(syncedAt).toLocaleString()}
              </span>
            )}
          </div>

          <p className="mt-2 text-xs leading-relaxed text-slate-400">
            Filtered using real 64-bit Discord permission checks: only servers where you are{' '}
            <strong className="text-slate-200">Owner</strong>, hold{' '}
            <strong className="text-slate-200">Administrator</strong>, or hold{' '}
            <strong className="text-slate-200">Manage Server</strong> appear here.
          </p>

          {!discordConnected ? (
            <div className="mt-6 rounded-2xl border border-dashed border-slate-700 bg-obsidian-950/70 p-8 text-center">
              <ShieldAlert className="mx-auto h-8 w-8 text-cyan-400" />
              <h3 className="mt-3 font-display text-lg font-bold text-white">
                No Discord Account Linked Yet
              </h3>
              <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-slate-400">
                Once you connect your Discord account via OAuth2, every server you are authorized to
                manage will appear here cleanly — zero placeholder or fake server records are ever
                shown.
              </p>
            </div>
          ) : guilds.length === 0 ? (
            <div className="mt-6 rounded-2xl border border-slate-800 bg-obsidian-950/70 p-8 text-center">
              <p className="text-sm font-medium text-slate-200">
                No manageable Discord servers found on this Discord account.
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Create a Discord server or obtain Manage Server permission, then click Sync Servers.
              </p>
            </div>
          ) : (
            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              {guilds.map((guild) => (
                <div
                  key={guild.guildId}
                  className="rounded-xl border border-slate-800 bg-obsidian-950/85 p-4"
                >
                  <div className="flex items-center gap-3">
                    {guild.iconUrl ? (
                      <img
                        src={guild.iconUrl}
                        alt={guild.name}
                        className="h-11 w-11 rounded-xl border border-slate-700"
                      />
                    ) : (
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-800 font-display text-sm font-bold text-cyan-300">
                        {guild.name.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="truncate font-display text-sm font-bold text-white">
                        {guild.name}
                      </p>
                      <p className="truncate font-mono text-[11px] text-slate-400">
                        ID: {guild.guildId}
                      </p>
                    </div>
                  </div>
                  <div className="mt-3 flex items-center justify-between border-t border-slate-800/80 pt-3">
                    <span className="rounded-full border border-emerald-400/35 bg-emerald-500/10 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-300">
                      {guild.accessRole}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedGuildId(guild.guildId)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-400/40 bg-cyan-400/10 px-2.5 py-1 text-xs font-semibold text-cyan-200 transition hover:bg-cyan-400/20"
                    >
                      <Sliders className="h-3.5 w-3.5" />
                      <span>Configure Bots</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-obsidian-950/75 p-4 text-xs text-slate-300">
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-1.5 font-mono text-cyan-300">
                <Database className="h-3.5 w-3.5" />
                {engineStatus?.storageEngine ?? 'local-file-fallback'}
              </span>
              <span className="inline-flex items-center gap-1.5 font-mono text-emerald-300">
                <Activity className="h-3.5 w-3.5" />
                {engineStatus?.registeredModulesCount ?? 10} Modules ·{' '}
                {engineStatus?.jobs?.length ?? 0} Background Jobs
              </span>
            </div>
            <Link to="/marketplace" className="font-semibold text-cyan-300 hover:text-cyan-200">
              Open Bot Marketplace -&gt;
            </Link>
          </div>
        </section>
      </div>

      {selectedGuildId && (
        <ServerBotConfigPanel
          guildId={selectedGuildId}
          onClose={() => setSelectedGuildId(null)}
        />
      )}

      <AiEnginePlayground />
      <VoiceStatusCard />
    </div>
  );
}
