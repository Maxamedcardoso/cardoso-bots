import type {
  GuildTicketsOverviewResponse,
  TicketPriority,
  TicketRecordSummary,
  TicketSettingsInput,
} from '@cardoso/shared';
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  Lock,
  RefreshCw,
  Save,
  Search,
  Sparkles,
  Star,
  Ticket,
  Unlock,
} from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  fetchGuildTicketsOverview,
  saveGuildTicketSettings,
  updateGuildTicketAction,
} from '../lib/api';

interface TicketsStudioPanelProps {
  guildId: string;
  guildName: string;
  onSaved?: () => void;
}

function getDepartmentEmoji(name: string): string {
  const lower = name.toLowerCase();
  if (/(tech|bug|farsamo|bot|error|dev|fix)/.test(lower)) return '🛠️';
  if (/(report|abuse|appeal|ban|warbixin|dacwo|mod)/.test(lower)) return '🚨';
  if (/(bill|pay|vip|shop|order|lacag|donate|store)/.test(lower)) return '💳';
  if (/(partner|collab|biz|business|sponsor|event)/.test(lower)) return '🤝';
  if (/(general|help|support|caawimaad|guud|question)/.test(lower)) return '💬';
  return '🎫';
}

const PRIORITY_STYLES: Record<TicketPriority, string> = {
  LOW: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
  NORMAL: 'border-cyan-500/40 bg-cyan-500/15 text-cyan-200',
  HIGH: 'border-orange-500/40 bg-orange-500/15 text-orange-200',
  URGENT: 'border-rose-500/50 bg-rose-500/20 text-rose-200',
};

export function TicketsStudioPanel({ guildId, guildName, onSaved }: TicketsStudioPanelProps) {
  const [data, setData] = useState<GuildTicketsOverviewResponse | null>(null);
  const [form, setForm] = useState<TicketSettingsInput>({
    enabled: true,
    departments: 'General, Technical, Reports, Billing',
    categoryId: '',
    staffRoleId: '',
    logChannelId: '',
    maxOpenPerUser: 2,
    panelTitle: 'CARDOSO Support Desk',
    panelDescription:
      'Choose a department below to open a private support channel with our staff team.',
    welcomeMessage:
      'Welcome {user}! Thank you for opening a **{department}** ticket (`{ticketId}`). Staff will reply shortly.',
    collectFeedback: true,
  });

  const [previewStyle, setPreviewStyle] = useState<'dropdown' | 'buttons'>('dropdown');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'OPEN' | 'CLAIMED' | 'CLOSED'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTranscriptTicket, setSelectedTranscriptTicket] =
    useState<TicketRecordSummary | null>(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyTicketId, setBusyTicketId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadTickets = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const overview = await fetchGuildTicketsOverview(guildId);
      setData(overview);
      setForm(overview.settings);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load CARDOSO TICKETS Studio.');
    } finally {
      setLoading(false);
    }
  }, [guildId]);

  useEffect(() => {
    setSelectedTranscriptTicket(null);
    void loadTickets();
  }, [loadTickets]);

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await saveGuildTicketSettings(guildId, form);
      setForm(res.settings);
      setFeedback(res.message);
      await loadTickets();
      onSaved?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save ticket settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleTicketAction = async (
    ticketId: string,
    action: 'close' | 'reopen' | 'priority',
    priority?: TicketPriority
  ) => {
    setBusyTicketId(ticketId);
    setError(null);
    setFeedback(null);
    try {
      const res = await updateGuildTicketAction(guildId, ticketId, { action, priority });
      setFeedback(res.message);
      await loadTickets();
      onSaved?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update ticket.');
    } finally {
      setBusyTicketId(null);
    }
  };

  const parsedDepartments = form.departments
    .split(',')
    .map((d) => d.trim())
    .filter(Boolean)
    .slice(0, 10);

  const normalizedSearch = searchQuery.trim().toLowerCase();
  const visibleTickets = (data?.tickets ?? []).filter((t) => {
    if (statusFilter !== 'ALL' && t.status !== statusFilter) return false;
    if (normalizedSearch) {
      const hay = [
        t.id,
        t.department,
        t.subject,
        t.creatorUsername ?? '',
        t.creatorDiscordId,
        t.assigneeUsername ?? '',
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(normalizedSearch);
    }
    return true;
  });

  return (
    <div className="mt-6 space-y-6">
      {/* KPI Metrics Strip */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div className="glass-panel border-emerald-500/30 p-4">
          <p className="text-xs text-slate-400">Open Tickets</p>
          <p className="mt-1 font-display text-2xl font-bold text-emerald-300">
            {data?.stats.open ?? 0}
          </p>
        </div>
        <div className="glass-panel border-cyan-500/30 p-4">
          <p className="text-xs text-slate-400">Claimed by Staff</p>
          <p className="mt-1 font-display text-2xl font-bold text-cyan-300">
            {data?.stats.claimed ?? 0}
          </p>
        </div>
        <div className="glass-panel border-slate-700/80 p-4">
          <p className="text-xs text-slate-400">Closed &amp; Archived</p>
          <p className="mt-1 font-display text-2xl font-bold text-slate-200">
            {data?.stats.closed ?? 0}
          </p>
        </div>
        <div className="glass-panel border-amber-400/30 p-4">
          <p className="text-xs text-slate-400">Avg Satisfaction</p>
          <p className="mt-1 flex items-center gap-1.5 font-display text-2xl font-bold text-amber-300">
            <Star className="h-5 w-5 fill-amber-300 text-amber-300" />
            <span>{data?.stats.averageRating ? `${data.stats.averageRating}/5` : '—'}</span>
          </p>
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-emerald-400/45 bg-emerald-500/10 p-3.5 text-sm text-emerald-200"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          <span>{feedback}</span>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-rose-400/45 bg-rose-500/10 p-3.5 text-sm text-rose-200"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
          <span>{error}</span>
        </div>
      )}

      {/* Split Panel: Config Form + Live Discord Preview */}
      <div className="grid gap-6 xl:grid-cols-12">
        <form onSubmit={handleSaveSettings} className="glass-panel space-y-4 p-6 xl:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-emerald-300">
              <Ticket className="h-5 w-5" />
              <h3 className="font-display text-xl font-bold text-white">
                CARDOSO TICKETS Studio
              </h3>
            </div>
            <span className="rounded-full border border-cyan-400/35 bg-cyan-400/10 px-2.5 py-0.5 font-mono text-[10px] text-cyan-200">
              {data?.storageEngine ?? 'syncing'}
            </span>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex items-center justify-between rounded-xl border border-slate-800 bg-obsidian-950/80 px-3.5 py-2.5 text-xs">
              <span className="font-semibold text-white">Enable CARDOSO TICKETS</span>
              <input
                type="checkbox"
                checked={form.enabled}
                onChange={(e) => setForm((f) => ({ ...f, enabled: e.target.checked }))}
                className="h-4 w-4 accent-emerald-400"
              />
            </label>
            <label className="flex items-center justify-between rounded-xl border border-slate-800 bg-obsidian-950/80 px-3.5 py-2.5 text-xs">
              <span className="font-semibold text-white">1–5 Star Rating on Close</span>
              <input
                type="checkbox"
                checked={form.collectFeedback}
                onChange={(e) => setForm((f) => ({ ...f, collectFeedback: e.target.checked }))}
                className="h-4 w-4 accent-amber-400"
              />
            </label>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="tkt-panel-title" className="block text-xs font-semibold text-slate-300">
                Launcher Panel Title
              </label>
              <input
                id="tkt-panel-title"
                type="text"
                maxLength={100}
                value={form.panelTitle}
                onChange={(e) => setForm((f) => ({ ...f, panelTitle: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-slate-700 bg-obsidian-950 px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="tkt-max-open" className="block text-xs font-semibold text-slate-300">
                Max Open Tickets / Member (1–5)
              </label>
              <input
                id="tkt-max-open"
                type="number"
                min={1}
                max={5}
                value={form.maxOpenPerUser}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    maxOpenPerUser: Math.max(1, Math.min(5, Number(e.target.value) || 1)),
                  }))
                }
                className="mt-1 w-full rounded-xl border border-slate-700 bg-obsidian-950 px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="tkt-departments" className="block text-xs font-semibold text-slate-300">
              Support Departments (comma-separated)
            </label>
            <input
              id="tkt-departments"
              type="text"
              maxLength={240}
              value={form.departments}
              onChange={(e) => setForm((f) => ({ ...f, departments: e.target.value }))}
              placeholder="General, Technical, Reports, Billing"
              className="mt-1 w-full rounded-xl border border-slate-700 bg-obsidian-950 px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="tkt-panel-desc" className="block text-xs font-semibold text-slate-300">
              Launcher Panel Description
            </label>
            <textarea
              id="tkt-panel-desc"
              rows={2}
              maxLength={380}
              value={form.panelDescription}
              onChange={(e) => setForm((f) => ({ ...f, panelDescription: e.target.value }))}
              className="mt-1 w-full rounded-xl border border-slate-700 bg-obsidian-950 px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="tkt-welcome" className="block text-xs font-semibold text-slate-300">
              Inside-Ticket Welcome Message{' '}
              <span className="font-mono text-[10px] text-cyan-300">
                {'{user} {department} {ticketId}'}
              </span>
            </label>
            <textarea
              id="tkt-welcome"
              rows={2}
              maxLength={380}
              value={form.welcomeMessage}
              onChange={(e) => setForm((f) => ({ ...f, welcomeMessage: e.target.value }))}
              className="mt-1 w-full rounded-xl border border-slate-700 bg-obsidian-950 px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor="tkt-cat-id" className="block text-[11px] font-semibold text-slate-400">
                Category ID (Optional)
              </label>
              <input
                id="tkt-cat-id"
                type="text"
                maxLength={32}
                value={form.categoryId}
                onChange={(e) => setForm((f) => ({ ...f, categoryId: e.target.value }))}
                placeholder="Use /ticket setup"
                className="mt-1 w-full rounded-lg border border-slate-700 bg-obsidian-950 px-2.5 py-1.5 font-mono text-[11px] text-white focus:border-cyan-400 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="tkt-staff-id" className="block text-[11px] font-semibold text-slate-400">
                Staff Role ID (Optional)
              </label>
              <input
                id="tkt-staff-id"
                type="text"
                maxLength={32}
                value={form.staffRoleId}
                onChange={(e) => setForm((f) => ({ ...f, staffRoleId: e.target.value }))}
                placeholder="Use /ticket setup"
                className="mt-1 w-full rounded-lg border border-slate-700 bg-obsidian-950 px-2.5 py-1.5 font-mono text-[11px] text-white focus:border-cyan-400 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="tkt-log-id" className="block text-[11px] font-semibold text-slate-400">
                Log Channel ID (Optional)
              </label>
              <input
                id="tkt-log-id"
                type="text"
                maxLength={32}
                value={form.logChannelId}
                onChange={(e) => setForm((f) => ({ ...f, logChannelId: e.target.value }))}
                placeholder="Use /ticket setup"
                className="mt-1 w-full rounded-lg border border-slate-700 bg-obsidian-950 px-2.5 py-1.5 font-mono text-[11px] text-white focus:border-cyan-400 focus:outline-none"
              />
            </div>
          </div>

          <div className="pt-1">
            <button
              type="submit"
              disabled={saving}
              className="btn-primary py-2.5 disabled:opacity-60"
            >
              <Save className="h-4 w-4" />
              <span>{saving ? 'Saving Ticket Studio...' : 'Save Ticket Studio Settings'}</span>
            </button>
          </div>
        </form>

        {/* Right: Authentic Live Discord Panel Preview */}
        <aside className="glass-panel flex flex-col justify-between gap-4 p-6 xl:col-span-5">
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-cyan-300">
                <Sparkles className="h-4 w-4" />
                <h4 className="font-display text-sm font-bold uppercase tracking-wider text-white">
                  Live Discord Preview
                </h4>
              </div>
              <div className="flex rounded-lg border border-slate-800 bg-obsidian-950 p-0.5 text-[10px]">
                <button
                  type="button"
                  onClick={() => setPreviewStyle('dropdown')}
                  className={`rounded-md px-2 py-1 font-semibold transition ${
                    previewStyle === 'dropdown'
                      ? 'bg-cyan-400 text-obsidian-950'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Dropdown
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewStyle('buttons')}
                  className={`rounded-md px-2 py-1 font-semibold transition ${
                    previewStyle === 'buttons'
                      ? 'bg-cyan-400 text-obsidian-950'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Buttons
                </button>
              </div>
            </div>

            {/* Simulated Discord Message */}
            <div className="mt-4 rounded-2xl border border-slate-800 bg-[#1e1f22] p-4 shadow-xl">
              <div className="flex items-center gap-2">
                <div className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-cyan-400 to-indigo-500 text-[11px] font-bold text-slate-950">
                  CB
                </div>
                <span className="text-xs font-bold text-white">CARDOSO BOTS</span>
                <span className="rounded bg-[#5865f2] px-1.5 py-0.5 text-[9px] font-bold uppercase text-white">
                  APP
                </span>
                <span className="text-[10px] text-slate-400">Today</span>
              </div>

              <div className="mt-2.5 rounded-r-xl border-l-4 border-cyan-400 bg-[#2b2d31] p-3.5 text-xs">
                <p className="text-[10px] font-semibold text-slate-300">
                  {guildName} · Support Center
                </p>
                <p className="mt-1 font-display text-sm font-bold text-white">
                  🎫 {form.panelTitle || 'CARDOSO Support Desk'}
                </p>
                <p className="mt-1.5 leading-relaxed text-slate-300">
                  {form.panelDescription || 'Choose a department below to open a ticket.'}
                </p>

                <div className="mt-3 space-y-1">
                  <p className="text-[11px] font-bold text-white">Available Departments</p>
                  {parsedDepartments.map((dept) => (
                    <p key={dept} className="text-[11px] text-slate-300">
                      {getDepartmentEmoji(dept)}{' '}
                      <span className="font-semibold text-white">{dept}</span>
                    </p>
                  ))}
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2 border-t border-slate-700/60 pt-2.5 text-[10px]">
                  <div>
                    <p className="font-bold text-white">🔒 Private &amp; Secure</p>
                    <p className="text-slate-400">Only you &amp; staff</p>
                  </div>
                  <div>
                    <p className="font-bold text-white">⚡ Fast Routing</p>
                    <p className="text-slate-400">Max {form.maxOpenPerUser} open/user</p>
                  </div>
                </div>
              </div>

              {/* Interactive component preview */}
              <div className="mt-2.5">
                {previewStyle === 'dropdown' ? (
                  <div className="flex items-center justify-between rounded-lg border border-slate-700 bg-[#1e1f22] px-3 py-2 text-[11px] text-slate-300">
                    <span>🎫 Choose a support department to open a ticket...</span>
                    <span>▾</span>
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {parsedDepartments.slice(0, 5).map((dept) => (
                      <span
                        key={dept}
                        className="inline-flex items-center gap-1 rounded-md bg-[#5865f2] px-2.5 py-1 text-[11px] font-semibold text-white"
                      >
                        <span>{getDepartmentEmoji(dept)}</span>
                        <span>{dept}</span>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Quick Discord Deploy Cheat Sheet */}
          <div className="rounded-xl border border-slate-800 bg-obsidian-950/90 p-3.5 text-[11px] text-slate-300">
            <p className="font-semibold text-cyan-200">Publish in Discord (1 Command):</p>
            <code className="mt-1.5 block rounded-lg bg-obsidian-900 px-2.5 py-1.5 font-mono text-[11px] text-emerald-300">
              /ticket panel style:{previewStyle}
            </code>
            <p className="mt-2 text-slate-400">
              Use <code className="text-cyan-200">/ticket setup</code> in Discord to pick your
              Category, Staff Role &amp; Transcript Log Channel effortlessly.
            </p>
          </div>
        </aside>
      </div>

      {/* Live Support Ticket Queue + Inline Transcript Viewer */}
      <section className="glass-panel p-6">
        <div className="flex flex-col justify-between gap-3 md:flex-row md:items-center">
          <div>
            <h3 className="font-display text-xl font-bold text-white">
              Live Support Tickets ({visibleTickets.length})
            </h3>
            <p className="mt-0.5 text-xs text-slate-400">
              Synced live across Discord &amp; Web Dashboard. Close, reopen, reprioritize, or read
              archived transcripts directly.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                aria-label="Search tickets"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search ID, subject, user..."
                className="w-48 rounded-lg border border-slate-700 bg-obsidian-950 py-1.5 pl-8 pr-2.5 text-xs text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
              />
            </div>

            {(['ALL', 'OPEN', 'CLAIMED', 'CLOSED'] as const).map((pill) => (
              <button
                key={pill}
                type="button"
                onClick={() => setStatusFilter(pill)}
                className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition ${
                  statusFilter === pill
                    ? 'bg-cyan-400 text-obsidian-950'
                    : 'border border-slate-800 bg-obsidian-950 text-slate-300 hover:border-cyan-400/40'
                }`}
              >
                {pill}
              </button>
            ))}

            <button
              type="button"
              onClick={() => void loadTickets()}
              disabled={loading}
              aria-label="Refresh tickets"
              className="rounded-lg border border-slate-700 bg-obsidian-950 p-1.5 text-slate-300 hover:border-cyan-400 hover:text-white"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {loading && !data ? (
          <p className="mt-5 text-sm text-slate-400">Loading support tickets...</p>
        ) : visibleTickets.length === 0 ? (
          <p className="mt-5 text-sm text-slate-400">
            No support tickets match this filter yet. Publish a launcher panel with{' '}
            <code className="text-cyan-300">/ticket panel</code> in Discord!
          </p>
        ) : (
          <div className="mt-4 space-y-3">
            {visibleTickets.map((tkt) => {
              const prio: TicketPriority = tkt.priority ?? 'NORMAL';
              const isBusy = busyTicketId === tkt.id;
              const hasTranscript = Array.isArray(tkt.transcript) && tkt.transcript.length > 0;

              return (
                <div
                  key={tkt.id}
                  className="rounded-xl border border-slate-800 bg-obsidian-950/85 p-4 text-xs"
                >
                  <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-bold text-cyan-300">{tkt.id}</span>
                        <span
                          className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-bold ${
                            tkt.status === 'OPEN'
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : tkt.status === 'CLAIMED'
                                ? 'bg-sky-500/20 text-sky-300'
                                : 'bg-slate-800 text-slate-300'
                          }`}
                        >
                          {tkt.status}
                        </span>
                        <span
                          className={`rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold ${PRIORITY_STYLES[prio]}`}
                        >
                          {prio}
                        </span>
                        <span className="rounded-md bg-obsidian-900 px-2 py-0.5 text-[10px] text-slate-300">
                          {getDepartmentEmoji(tkt.department)} {tkt.department}
                        </span>
                        {tkt.feedbackRating && (
                          <span className="font-mono font-bold text-amber-300">
                            ★ {tkt.feedbackRating}/5
                          </span>
                        )}
                      </div>

                      <p className="font-semibold text-white">{tkt.subject}</p>
                      {tkt.details && (
                        <p className="line-clamp-2 text-[11px] text-slate-400">{tkt.details}</p>
                      )}
                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-400">
                        <span>
                          Creator:{' '}
                          <span className="text-slate-200">
                            {tkt.creatorUsername || tkt.creatorDiscordId}
                          </span>
                        </span>
                        {tkt.assigneeDiscordId && (
                          <span>
                            Staff:{' '}
                            <span className="text-cyan-200">
                              {tkt.assigneeUsername || tkt.assigneeDiscordId}
                            </span>
                          </span>
                        )}
                        <span>Opened: {tkt.createdAt.slice(0, 16).replace('T', ' ')}</span>
                        {tkt.closeReason && <span>Close reason: {tkt.closeReason}</span>}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        aria-label={`Priority for ${tkt.id}`}
                        disabled={isBusy}
                        value={prio}
                        onChange={(e) =>
                          void handleTicketAction(
                            tkt.id,
                            'priority',
                            e.target.value as TicketPriority
                          )
                        }
                        className="rounded-lg border border-slate-700 bg-obsidian-900 px-2 py-1 text-[11px] text-white"
                      >
                        <option value="LOW">LOW</option>
                        <option value="NORMAL">NORMAL</option>
                        <option value="HIGH">HIGH</option>
                        <option value="URGENT">URGENT</option>
                      </select>

                      {hasTranscript && (
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedTranscriptTicket(
                              selectedTranscriptTicket?.id === tkt.id ? null : tkt
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/40 bg-cyan-400/10 px-2.5 py-1 text-[11px] font-semibold text-cyan-200 hover:bg-cyan-400/20"
                        >
                          <FileText className="h-3 w-3" />
                          <span>
                            {selectedTranscriptTicket?.id === tkt.id
                              ? 'Hide Transcript'
                              : `Transcript (${tkt.transcript?.length ?? 0})`}
                          </span>
                        </button>
                      )}

                      {tkt.status === 'CLOSED' ? (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleTicketAction(tkt.id, 'reopen')}
                          className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/45 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-50"
                        >
                          <Unlock className="h-3 w-3" />
                          <span>Reopen</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleTicketAction(tkt.id, 'close')}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-500/45 bg-rose-500/10 px-2.5 py-1 text-[11px] font-semibold text-rose-200 hover:bg-rose-500/20 disabled:opacity-50"
                        >
                          <Lock className="h-3 w-3" />
                          <span>Close</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Inline Archived Transcript Reader */}
                  {selectedTranscriptTicket?.id === tkt.id && hasTranscript && (
                    <div className="mt-3 max-h-64 space-y-2 overflow-y-auto rounded-xl border border-slate-800 bg-obsidian-900/90 p-3">
                      <p className="text-[11px] font-semibold text-cyan-300">
                        Archived Transcript — {tkt.id}
                      </p>
                      {(tkt.transcript ?? []).map((msg, idx) => (
                        <div
                          key={`${tkt.id}-m-${idx}`}
                          className="rounded-lg border border-slate-800/80 bg-obsidian-950/90 px-3 py-2"
                        >
                          <div className="flex items-center justify-between gap-2 text-[10px]">
                            <span className="font-semibold text-white">{msg.authorTag}</span>
                            <span className="font-mono text-slate-500">
                              {msg.createdAt.slice(0, 19).replace('T', ' ')}
                            </span>
                          </div>
                          <p className="mt-1 whitespace-pre-wrap text-xs text-slate-300">
                            {msg.content}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
