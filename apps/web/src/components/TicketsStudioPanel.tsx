import type {
  GuildTicketsOverviewResponse,
  TicketDepartmentConfig,
  TicketFaqItem,
  TicketFormType,
  TicketLanguage,
  TicketPanelConfig,
  TicketPriority,
  TicketSettingsInput,
  TicketStatusKind,
} from '@cardoso/shared';
import {
  AlertCircle,
  Bot,
  CheckCircle2,
  Clock,
  FileText,
  History,
  Layers,
  Lock,
  MessageSquarePlus,
  Plus,
  RefreshCw,
  Save,
  Search,
  Shield,
  ShieldAlert,
  Sparkles,
  Star,
  StickyNote,
  Ticket,
  Trash2,
  Unlock,
  Users,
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

const DEFAULT_DEPARTMENTS: TicketDepartmentConfig[] = [
  {
    id: 'caawinaad',
    name: 'Caawinaad',
    emoji: '🎫',
    description: 'General support and questions.',
    formType: 'general',
    restrictedToHighStaff: false,
  },
  {
    id: 'report-player',
    name: 'Report Player',
    emoji: '🚨',
    description: 'Report a player.',
    formType: 'report-player',
    restrictedToHighStaff: false,
  },
  {
    id: 'report-leader',
    name: 'Report Leader',
    emoji: '🛡️',
    description: 'Report a server leader.',
    formType: 'report-leader',
    restrictedToHighStaff: true,
  },
  {
    id: 'report-admin',
    name: 'Report Admin',
    emoji: '⚠️',
    description: 'Report an administrator.',
    formType: 'report-admin',
    restrictedToHighStaff: true,
  },
];

const ACCENT_PRESETS = [
  { label: 'Electric Purple', hex: '#7c3aed' },
  { label: 'Neon Cyan', hex: '#06b6d4' },
  { label: 'Emerald Pulse', hex: '#10b981' },
  { label: 'Crimson Alert', hex: '#f43f5e' },
];

const PRIORITY_STYLES: Record<TicketPriority, string> = {
  LOW: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
  NORMAL: 'border-cyan-500/40 bg-cyan-500/15 text-cyan-200',
  HIGH: 'border-orange-500/40 bg-orange-500/15 text-orange-200',
  URGENT: 'border-rose-500/50 bg-rose-500/20 text-rose-200',
};

const STATUS_BADGE_STYLES: Record<TicketStatusKind, string> = {
  OPEN: 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/35',
  CLAIMED: 'bg-violet-500/20 text-violet-200 border border-violet-500/40',
  PENDING: 'bg-amber-500/20 text-amber-200 border border-amber-500/40',
  CLOSED: 'bg-slate-800 text-slate-300 border border-slate-700',
};

function getDepartmentEmoji(name: string): string {
  const lower = name.toLowerCase();
  if (/(report.*admin|admin)/.test(lower)) return '⚠️';
  if (/(report.*leader|leader|hoggaamiye)/.test(lower)) return '🛡️';
  if (/(report.*player|player|report|abuse|appeal|ban|dacwo)/.test(lower)) return '🚨';
  if (/(tech|bug|farsamo|bot|error|dev|fix)/.test(lower)) return '🛠️';
  if (/(bill|pay|vip|shop|order|lacag|donate|store)/.test(lower)) return '💳';
  if (/(partner|collab|biz|business|sponsor|event)/.test(lower)) return '🤝';
  if (/(caawinaad|caawimaad|general|help|support|guud|question)/.test(lower)) return '🎫';
  return '🎫';
}

function slugifyId(value: string, fallback: string): string {
  const clean = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  return clean || fallback;
}

function formatDuration(minutes: number | null | undefined): string {
  if (minutes === null || minutes === undefined) return '—';
  if (minutes < 60) return `${minutes}m`;
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return mins > 0 ? `${hrs}h ${mins}m` : `${hrs}h`;
}

function resolveDepartmentsFromSettings(settings: TicketSettingsInput): TicketDepartmentConfig[] {
  if (Array.isArray(settings.customDepartments) && settings.customDepartments.length > 0) {
    return settings.customDepartments;
  }
  const csv = (settings.departments ?? '')
    .split(',')
    .map((d) => d.trim())
    .filter(Boolean);
  if (csv.length === 0) return DEFAULT_DEPARTMENTS;

  return csv.slice(0, 10).map((name) => {
    const match = DEFAULT_DEPARTMENTS.find((d) => d.name.toLowerCase() === name.toLowerCase());
    if (match) return match;
    const lower = name.toLowerCase();
    const formType: TicketFormType = lower.includes('admin')
      ? 'report-admin'
      : lower.includes('leader')
        ? 'report-leader'
        : lower.includes('report') || lower.includes('player')
          ? 'report-player'
          : 'general';
    return {
      id: slugifyId(name, 'dept'),
      name,
      emoji: getDepartmentEmoji(name),
      description: `Private ${name} support channel.`,
      formType,
      restrictedToHighStaff: formType === 'report-leader' || formType === 'report-admin',
    };
  });
}

type StudioSubTab = 'general' | 'departments' | 'panels' | 'automation';

export function TicketsStudioPanel({ guildId, guildName, onSaved }: TicketsStudioPanelProps) {
  const [data, setData] = useState<GuildTicketsOverviewResponse | null>(null);
  const [form, setForm] = useState<TicketSettingsInput>({
    enabled: true,
    language: 'en',
    departments: 'Caawinaad, Report Player, Report Leader, Report Admin',
    customDepartments: DEFAULT_DEPARTMENTS,
    panels: [],
    faqs: [],
    categoryId: '',
    staffRoleId: '',
    highStaffRoleId: '',
    logChannelId: '',
    maxOpenPerUser: 2,
    channelNamingPattern: '🎫-{dept}-{num}',
    panelTitle: 'CARDOSO TICKETS',
    panelDescription:
      'Professional Support System — Choose a department below to open a private, encrypted-access support ticket.',
    panelColorHex: '#7c3aed',
    welcomeMessage:
      'Welcome {user}! Your **{department}** ticket (`{ticketId}`) is live. Our support team will respond shortly.',
    collectFeedback: true,
    inactivityReminderHours: 0,
    autoCloseHours: 0,
    aiAssistEnabled: false,
    aiAssistConsentAccepted: false,
  });

  const [activeSubTab, setActiveSubTab] = useState<StudioSubTab>('general');
  const [previewStyle, setPreviewStyle] = useState<'dropdown' | 'buttons'>('dropdown');
  const [previewPanelId, setPreviewPanelId] = useState<string>('default');
  const [statusFilter, setStatusFilter] = useState<'ALL' | TicketStatusKind>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const [openDrawer, setOpenDrawer] = useState<{
    ticketId: string;
    mode: 'transcript' | 'notes' | 'audit';
  } | null>(null);
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});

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
      const resolvedDepts = resolveDepartmentsFromSettings(overview.settings);
      setForm({
        ...overview.settings,
        language: overview.settings.language ?? 'en',
        panelColorHex: overview.settings.panelColorHex || '#7c3aed',
        channelNamingPattern: overview.settings.channelNamingPattern || '🎫-{dept}-{num}',
        highStaffRoleId: overview.settings.highStaffRoleId ?? '',
        customDepartments: resolvedDepts,
        panels: overview.settings.panels ?? [],
        faqs: overview.settings.faqs ?? [],
        inactivityReminderHours: overview.settings.inactivityReminderHours ?? 0,
        autoCloseHours: overview.settings.autoCloseHours ?? 0,
        aiAssistEnabled: Boolean(overview.settings.aiAssistEnabled),
        aiAssistConsentAccepted: Boolean(overview.settings.aiAssistConsentAccepted),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load CARDOSO TICKETS Studio.');
    } finally {
      setLoading(false);
    }
  }, [guildId]);

  useEffect(() => {
    setOpenDrawer(null);
    void loadTickets();
  }, [loadTickets]);

  const activeDepartments: TicketDepartmentConfig[] =
    form.customDepartments && form.customDepartments.length > 0
      ? form.customDepartments
      : resolveDepartmentsFromSettings(form);

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setFeedback(null);
    try {
      const payload: TicketSettingsInput = {
        ...form,
        departments: activeDepartments.map((d) => d.name).join(', '),
        customDepartments: activeDepartments,
      };
      const res = await saveGuildTicketSettings(guildId, payload);
      const savedDepts = resolveDepartmentsFromSettings(res.settings);
      setForm({
        ...res.settings,
        customDepartments: savedDepts,
        panels: res.settings.panels ?? [],
        faqs: res.settings.faqs ?? [],
      });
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
    action: 'close' | 'reopen' | 'priority' | 'pending' | 'unclaim' | 'transfer' | 'note',
    extra?: { priority?: TicketPriority; department?: string; noteText?: string }
  ) => {
    setBusyTicketId(ticketId);
    setError(null);
    setFeedback(null);
    try {
      const res = await updateGuildTicketAction(guildId, ticketId, {
        action,
        priority: extra?.priority,
        department: extra?.department,
        noteText: extra?.noteText,
      });
      setFeedback(res.message);
      if (action === 'note') {
        setNoteDrafts((prev) => ({ ...prev, [ticketId]: '' }));
      }
      await loadTickets();
      onSaved?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update ticket.');
    } finally {
      setBusyTicketId(null);
    }
  };

  // Department CRUD helpers
  const updateDepartment = (index: number, patch: Partial<TicketDepartmentConfig>) => {
    setForm((prev) => {
      const list = [...(prev.customDepartments ?? activeDepartments)];
      const current = list[index];
      if (!current) return prev;
      const nextItem = { ...current, ...patch };
      if (patch.name !== undefined) {
        nextItem.id = slugifyId(patch.name, current.id);
      }
      list[index] = nextItem;
      return {
        ...prev,
        customDepartments: list,
        departments: list.map((d) => d.name).join(', '),
      };
    });
  };

  const addDepartment = () => {
    setForm((prev) => {
      const list = [...(prev.customDepartments ?? activeDepartments)];
      if (list.length >= 10) return prev;
      const idx = list.length + 1;
      list.push({
        id: `dept-${idx}`,
        name: `Department ${idx}`,
        emoji: '🎫',
        description: 'Dedicated support department.',
        formType: 'general',
        restrictedToHighStaff: false,
      });
      return {
        ...prev,
        customDepartments: list,
        departments: list.map((d) => d.name).join(', '),
      };
    });
  };

  const removeDepartment = (index: number) => {
    setForm((prev) => {
      const list = [...(prev.customDepartments ?? activeDepartments)];
      if (list.length <= 1) return prev;
      list.splice(index, 1);
      return {
        ...prev,
        customDepartments: list,
        departments: list.map((d) => d.name).join(', '),
      };
    });
  };

  // Multi-panel CRUD helpers
  const addPanel = () => {
    setForm((prev) => {
      const list = [...(prev.panels ?? [])];
      if (list.length >= 8) return prev;
      const idx = list.length + 1;
      const newPanel: TicketPanelConfig = {
        id: `panel-${idx}`,
        name: `Support Panel ${idx}`,
        title: `CARDOSO TICKETS — Desk #${idx}`,
        description: 'Select the right department below for fast, private assistance.',
        colorHex: prev.panelColorHex || '#7c3aed',
        style: 'dropdown',
        departmentIds: activeDepartments.map((d) => d.id),
      };
      list.push(newPanel);
      return { ...prev, panels: list };
    });
  };

  const updatePanel = (index: number, patch: Partial<TicketPanelConfig>) => {
    setForm((prev) => {
      const list = [...(prev.panels ?? [])];
      const current = list[index];
      if (!current) return prev;
      list[index] = { ...current, ...patch };
      return { ...prev, panels: list };
    });
  };

  const removePanel = (index: number) => {
    setForm((prev) => {
      const list = [...(prev.panels ?? [])];
      const removed = list[index];
      list.splice(index, 1);
      if (removed && previewPanelId === removed.id) {
        setPreviewPanelId('default');
      }
      return { ...prev, panels: list };
    });
  };

  // FAQ CRUD helpers
  const addFaq = () => {
    setForm((prev) => {
      const list = [...(prev.faqs ?? [])];
      if (list.length >= 12) return prev;
      const idx = list.length + 1;
      const nextFaq: TicketFaqItem = {
        id: `faq-${idx}`,
        trigger: 'password, login, role',
        question: 'How do I verify my account or claim roles?',
        answer: 'Follow #rules and open a Caawinaad ticket if you still need manual verification.',
      };
      list.push(nextFaq);
      return { ...prev, faqs: list };
    });
  };

  const updateFaq = (index: number, patch: Partial<TicketFaqItem>) => {
    setForm((prev) => {
      const list = [...(prev.faqs ?? [])];
      const current = list[index];
      if (!current) return prev;
      list[index] = { ...current, ...patch };
      return { ...prev, faqs: list };
    });
  };

  const removeFaq = (index: number) => {
    setForm((prev) => {
      const list = [...(prev.faqs ?? [])];
      list.splice(index, 1);
      return { ...prev, faqs: list };
    });
  };

  // Setup readiness checklist
  const setupChecklist = [
    { label: 'Module Enabled', done: form.enabled },
    { label: 'Departments Configured', done: activeDepartments.length > 0 },
    { label: 'Ticket Category ID', done: Boolean(form.categoryId?.trim()) },
    { label: 'Support Staff Role', done: Boolean(form.staffRoleId?.trim()) },
    { label: 'Senior Staff Role (Reports)', done: Boolean(form.highStaffRoleId?.trim()) },
    { label: 'Transcript Log Channel', done: Boolean(form.logChannelId?.trim()) },
  ];
  const completedSteps = setupChecklist.filter((s) => s.done).length;

  // Live Preview Panel resolution
  const activePreviewPanel =
    previewPanelId === 'default'
      ? null
      : (form.panels ?? []).find((p) => p.id === previewPanelId) ?? null;

  const previewTitle = activePreviewPanel?.title || form.panelTitle || 'CARDOSO TICKETS';
  const previewDescription =
    activePreviewPanel?.description ||
    form.panelDescription ||
    'Choose a department below to open a private support ticket.';
  const previewAccentHex = activePreviewPanel?.colorHex || form.panelColorHex || '#7c3aed';
  const previewDepartments = activePreviewPanel
    ? activeDepartments.filter((d) => activePreviewPanel.departmentIds.includes(d.id))
    : activeDepartments;
  const effectivePreviewDepartments =
    previewDepartments.length > 0 ? previewDepartments : activeDepartments;

  // Ticket filtering
  const normalizedSearch = searchQuery.trim().toLowerCase();
  const visibleTickets = (data?.tickets ?? []).filter((t) => {
    if (statusFilter !== 'ALL' && t.status !== statusFilter) return false;
    if (normalizedSearch) {
      const hay = [
        t.id,
        t.ticketNumber ? `#${String(t.ticketNumber).padStart(4, '0')}` : '',
        t.department,
        t.subject,
        t.reportedTarget ?? '',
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

  const stats = data?.stats;

  return (
    <div className="mt-6 space-y-6">
      {/* Futuristic Brand Hero Header */}
      <div className="relative overflow-hidden rounded-2xl border border-violet-500/35 bg-gradient-to-r from-[#090d1e] via-[#10132e] to-[#081b26] p-5 shadow-lg shadow-violet-950/30">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div className="flex items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-violet-400/40 bg-gradient-to-br from-violet-600/40 to-cyan-500/30 text-cyan-200 shadow-inner">
              <Shield className="h-6 w-6" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-display text-xl font-bold tracking-tight text-white">
                  CARDOSO TICKETS Studio
                </h3>
                <span className="rounded-full border border-violet-400/40 bg-violet-500/20 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-violet-200">
                  {data?.storageEngine ?? 'syncing'}
                </span>
                <span className="rounded-full border border-cyan-400/40 bg-cyan-500/15 px-2 py-0.5 font-mono text-[10px] uppercase text-cyan-200">
                  {form.language.toUpperCase()}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-300">
                Support Made Simple. Communities Made Stronger. — Real-time support operations for{' '}
                <span className="font-semibold text-cyan-200">{guildName}</span>.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <span className="rounded-xl border border-slate-700/80 bg-obsidian-950/75 px-3 py-1.5 text-slate-300">
              Setup Readiness:{' '}
              <strong className="text-cyan-300">
                {completedSteps}/{setupChecklist.length}
              </strong>
            </span>
            <code className="rounded-xl border border-violet-500/35 bg-obsidian-950/85 px-3 py-1.5 font-mono text-violet-200">
              /ticket check
            </code>
            <code className="rounded-xl border border-cyan-500/35 bg-obsidian-950/85 px-3 py-1.5 font-mono text-cyan-200">
              /ticket test
            </code>
          </div>
        </div>
      </div>

      {/* Real Analytics KPI Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-7">
        <div className="glass-panel border-emerald-500/30 p-3.5">
          <p className="text-[11px] text-slate-400">Open</p>
          <p className="mt-1 font-display text-2xl font-bold text-emerald-300">
            {stats?.open ?? 0}
          </p>
        </div>
        <div className="glass-panel border-violet-500/35 p-3.5">
          <p className="text-[11px] text-slate-400">Claimed</p>
          <p className="mt-1 font-display text-2xl font-bold text-violet-300">
            {stats?.claimed ?? 0}
          </p>
        </div>
        <div className="glass-panel border-amber-500/35 p-3.5">
          <p className="text-[11px] text-slate-400">Pending</p>
          <p className="mt-1 font-display text-2xl font-bold text-amber-300">
            {stats?.pending ?? 0}
          </p>
        </div>
        <div className="glass-panel border-slate-700/80 p-3.5">
          <p className="text-[11px] text-slate-400">Closed</p>
          <p className="mt-1 font-display text-2xl font-bold text-slate-200">
            {stats?.closed ?? 0}
          </p>
        </div>
        <div className="glass-panel border-cyan-500/30 p-3.5">
          <p className="flex items-center gap-1 text-[11px] text-slate-400">
            <Clock className="h-3 w-3 text-cyan-400" />
            <span>1st Response</span>
          </p>
          <p className="mt-1 font-display text-xl font-bold text-cyan-300">
            {formatDuration(stats?.avgFirstResponseMinutes)}
          </p>
        </div>
        <div className="glass-panel border-indigo-500/30 p-3.5">
          <p className="flex items-center gap-1 text-[11px] text-slate-400">
            <Clock className="h-3 w-3 text-indigo-400" />
            <span>Avg Resolve</span>
          </p>
          <p className="mt-1 font-display text-xl font-bold text-indigo-200">
            {formatDuration(stats?.avgResolutionMinutes)}
          </p>
        </div>
        <div className="glass-panel border-amber-400/30 p-3.5">
          <p className="text-[11px] text-slate-400">Satisfaction</p>
          <p className="mt-1 flex items-center gap-1 font-display text-xl font-bold text-amber-300">
            <Star className="h-4 w-4 fill-amber-300 text-amber-300" />
            <span>{stats?.averageRating ? `${stats.averageRating}/5` : '—'}</span>
          </p>
        </div>
      </div>

      {/* Real Department Breakdown + Staff Leaderboard (shown when real data exists) */}
      {((stats?.byDepartment?.length ?? 0) > 0 || (stats?.staffLeaderboard?.length ?? 0) > 0) && (
        <div className="grid gap-4 md:grid-cols-2">
          <div className="glass-panel border-violet-500/20 p-4">
            <h4 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-violet-200">
              <Layers className="h-3.5 w-3.5 text-violet-400" />
              <span>Tickets by Department</span>
            </h4>
            <div className="mt-3 space-y-2">
              {(stats?.byDepartment ?? []).map((row) => (
                <div
                  key={row.department}
                  className="flex items-center justify-between rounded-lg border border-slate-800/80 bg-obsidian-950/75 px-3 py-2 text-xs"
                >
                  <span className="font-medium text-white">
                    {getDepartmentEmoji(row.department)} {row.department}
                  </span>
                  <div className="flex items-center gap-3 font-mono text-[11px]">
                    <span className="text-emerald-300">{row.open} active</span>
                    <span className="text-slate-400">{row.total} total</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="glass-panel border-cyan-500/20 p-4">
            <h4 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-cyan-200">
              <Users className="h-3.5 w-3.5 text-cyan-400" />
              <span>Staff Workload Leaderboard</span>
            </h4>
            {(stats?.staffLeaderboard?.length ?? 0) === 0 ? (
              <p className="mt-3 text-xs text-slate-400">
                No staff assignments recorded yet. Claim or assign tickets to track live workload.
              </p>
            ) : (
              <div className="mt-3 space-y-2">
                {(stats?.staffLeaderboard ?? []).slice(0, 6).map((member, i) => (
                  <div
                    key={member.staffDiscordId}
                    className="flex items-center justify-between rounded-lg border border-slate-800/80 bg-obsidian-950/75 px-3 py-2 text-xs"
                  >
                    <span className="font-medium text-white">
                      <span className="mr-2 font-mono text-cyan-400">#{i + 1}</span>
                      {member.staffUsername}
                    </span>
                    <div className="flex items-center gap-3 font-mono text-[11px]">
                      <span className="text-violet-300">{member.activeCount} active</span>
                      <span className="text-slate-300">{member.handledCount} handled</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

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

      {/* Split Panel: Multi-tab Studio Config + Futuristic Live Discord Preview */}
      <div className="grid gap-6 xl:grid-cols-12">
        <form
          onSubmit={handleSaveSettings}
          className="glass-panel flex flex-col justify-between space-y-4 border-violet-500/25 p-5 sm:p-6 xl:col-span-7"
        >
          <div className="space-y-4">
            {/* Sub-tab Navigation */}
            <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-800 bg-obsidian-950/90 p-1">
              {(
                [
                  { id: 'general', label: 'General & Branding' },
                  { id: 'departments', label: `Departments (${activeDepartments.length})` },
                  { id: 'panels', label: `Multi-Panels (${form.panels?.length ?? 0})` },
                  { id: 'automation', label: 'Automation, FAQ & AI' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveSubTab(tab.id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    activeSubTab === tab.id
                      ? 'bg-gradient-to-r from-violet-600 to-cyan-500 text-white shadow-sm'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* SUB-TAB 1: GENERAL & BRANDING */}
            {activeSubTab === 'general' && (
              <div className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-3">
                  <label className="flex items-center justify-between rounded-xl border border-slate-800 bg-obsidian-950/80 px-3 py-2.5 text-xs">
                    <span className="font-semibold text-white">Enable Tickets</span>
                    <input
                      type="checkbox"
                      checked={form.enabled}
                      onChange={(e) => setForm((f) => ({ ...f, enabled: e.target.checked }))}
                      className="h-4 w-4 accent-violet-500"
                    />
                  </label>
                  <label className="flex items-center justify-between rounded-xl border border-slate-800 bg-obsidian-950/80 px-3 py-2.5 text-xs">
                    <span className="font-semibold text-white">1–5★ Feedback</span>
                    <input
                      type="checkbox"
                      checked={form.collectFeedback}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, collectFeedback: e.target.checked }))
                      }
                      className="h-4 w-4 accent-amber-400"
                    />
                  </label>
                  <div className="rounded-xl border border-slate-800 bg-obsidian-950/80 px-3 py-1.5">
                    <label htmlFor="tkt-lang" className="block text-[10px] text-slate-400">
                      Bot Language
                    </label>
                    <select
                      id="tkt-lang"
                      value={form.language}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, language: e.target.value as TicketLanguage }))
                      }
                      className="w-full bg-transparent text-xs font-semibold text-cyan-200 focus:outline-none"
                    >
                      <option value="en" className="bg-slate-950 text-white">
                        English (EN)
                      </option>
                      <option value="so" className="bg-slate-950 text-white">
                        Soomaali (SO)
                      </option>
                      <option value="ar" className="bg-slate-950 text-white">
                        العربية (AR)
                      </option>
                    </select>
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="tkt-panel-title"
                      className="block text-xs font-semibold text-slate-300"
                    >
                      Main Panel Title
                    </label>
                    <input
                      id="tkt-panel-title"
                      type="text"
                      maxLength={100}
                      value={form.panelTitle}
                      onChange={(e) => setForm((f) => ({ ...f, panelTitle: e.target.value }))}
                      className="mt-1 w-full rounded-xl border border-slate-700 bg-obsidian-950 px-3 py-2 text-xs text-white focus:border-violet-400 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="tkt-accent-color"
                      className="block text-xs font-semibold text-slate-300"
                    >
                      Futuristic Accent Color
                    </label>
                    <div className="mt-1 flex items-center gap-2">
                      {ACCENT_PRESETS.map((preset) => (
                        <button
                          key={preset.hex}
                          type="button"
                          title={preset.label}
                          onClick={() => setForm((f) => ({ ...f, panelColorHex: preset.hex }))}
                          className={`h-7 w-7 rounded-lg border-2 transition ${
                            form.panelColorHex?.toLowerCase() === preset.hex
                              ? 'scale-105 border-white'
                              : 'border-slate-700 opacity-75 hover:opacity-100'
                          }`}
                          style={{ backgroundColor: preset.hex }}
                        />
                      ))}
                      <input
                        id="tkt-accent-color"
                        type="text"
                        maxLength={7}
                        value={form.panelColorHex ?? '#7c3aed'}
                        onChange={(e) =>
                          setForm((f) => ({ ...f, panelColorHex: e.target.value }))
                        }
                        className="w-24 rounded-lg border border-slate-700 bg-obsidian-950 px-2 py-1.5 font-mono text-xs text-white focus:border-cyan-400 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="tkt-panel-desc"
                    className="block text-xs font-semibold text-slate-300"
                  >
                    Launcher Panel Description
                  </label>
                  <textarea
                    id="tkt-panel-desc"
                    rows={2}
                    maxLength={380}
                    value={form.panelDescription}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, panelDescription: e.target.value }))
                    }
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-obsidian-950 px-3 py-2 text-xs text-white focus:border-violet-400 focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="tkt-welcome"
                    className="block text-xs font-semibold text-slate-300"
                  >
                    Inside-Ticket Welcome Message{' '}
                    <span className="font-mono text-[10px] text-cyan-300">
                      {'{user} {department} {ticketId} {num}'}
                    </span>
                  </label>
                  <textarea
                    id="tkt-welcome"
                    rows={2}
                    maxLength={380}
                    value={form.welcomeMessage}
                    onChange={(e) => setForm((f) => ({ ...f, welcomeMessage: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-obsidian-950 px-3 py-2 text-xs text-white focus:border-violet-400 focus:outline-none"
                  />
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="tkt-channel-pattern"
                      className="block text-xs font-semibold text-slate-300"
                    >
                      Channel Naming Pattern{' '}
                      <span className="font-mono text-[10px] text-slate-400">
                        {'{dept} {num} {user}'}
                      </span>
                    </label>
                    <input
                      id="tkt-channel-pattern"
                      type="text"
                      maxLength={60}
                      value={form.channelNamingPattern ?? '🎫-{dept}-{num}'}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, channelNamingPattern: e.target.value }))
                      }
                      className="mt-1 w-full rounded-xl border border-slate-700 bg-obsidian-950 px-3 py-2 font-mono text-xs text-white focus:border-cyan-400 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="tkt-max-open"
                      className="block text-xs font-semibold text-slate-300"
                    >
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

                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <label
                      htmlFor="tkt-cat-id"
                      className="block text-[11px] font-semibold text-slate-400"
                    >
                      Category ID
                    </label>
                    <input
                      id="tkt-cat-id"
                      type="text"
                      maxLength={32}
                      value={form.categoryId}
                      onChange={(e) => setForm((f) => ({ ...f, categoryId: e.target.value }))}
                      placeholder="/ticket setup"
                      className="mt-1 w-full rounded-lg border border-slate-700 bg-obsidian-950 px-2.5 py-1.5 font-mono text-[11px] text-white focus:border-cyan-400 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="tkt-staff-id"
                      className="block text-[11px] font-semibold text-slate-400"
                    >
                      Support Staff Role
                    </label>
                    <input
                      id="tkt-staff-id"
                      type="text"
                      maxLength={32}
                      value={form.staffRoleId}
                      onChange={(e) => setForm((f) => ({ ...f, staffRoleId: e.target.value }))}
                      placeholder="/ticket setup"
                      className="mt-1 w-full rounded-lg border border-slate-700 bg-obsidian-950 px-2.5 py-1.5 font-mono text-[11px] text-white focus:border-cyan-400 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="tkt-high-staff-id"
                      className="block text-[11px] font-semibold text-violet-300"
                    >
                      Senior / Admin Role
                    </label>
                    <input
                      id="tkt-high-staff-id"
                      type="text"
                      maxLength={32}
                      value={form.highStaffRoleId ?? ''}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, highStaffRoleId: e.target.value }))
                      }
                      placeholder="Leader/Admin reports"
                      className="mt-1 w-full rounded-lg border border-violet-500/40 bg-obsidian-950 px-2.5 py-1.5 font-mono text-[11px] text-white focus:border-violet-400 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="tkt-log-id"
                      className="block text-[11px] font-semibold text-slate-400"
                    >
                      Transcript Log ID
                    </label>
                    <input
                      id="tkt-log-id"
                      type="text"
                      maxLength={32}
                      value={form.logChannelId}
                      onChange={(e) => setForm((f) => ({ ...f, logChannelId: e.target.value }))}
                      placeholder="/ticket setup"
                      className="mt-1 w-full rounded-lg border border-slate-700 bg-obsidian-950 px-2.5 py-1.5 font-mono text-[11px] text-white focus:border-cyan-400 focus:outline-none"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* SUB-TAB 2: DEPARTMENTS & CUSTOM FORMS */}
            {activeSubTab === 'departments' && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-slate-300">
                    Configure departments, icons, modal form types, and confidential high-staff
                    isolation.
                  </p>
                  <button
                    type="button"
                    onClick={addDepartment}
                    disabled={activeDepartments.length >= 10}
                    className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/40 bg-cyan-500/15 px-2.5 py-1.5 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/25 disabled:opacity-50"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add Department</span>
                  </button>
                </div>

                <div className="space-y-2.5">
                  {activeDepartments.map((dept, index) => (
                    <div
                      key={`${dept.id}-${index}`}
                      className="rounded-xl border border-slate-800 bg-obsidian-950/85 p-3 text-xs"
                    >
                      <div className="grid gap-2 sm:grid-cols-12">
                        <input
                          type="text"
                          aria-label={`Emoji for department ${index + 1}`}
                          maxLength={8}
                          value={dept.emoji}
                          onChange={(e) => updateDepartment(index, { emoji: e.target.value })}
                          className="rounded-lg border border-slate-700 bg-obsidian-900 px-2 py-1.5 text-center sm:col-span-2"
                        />
                        <input
                          type="text"
                          aria-label={`Name for department ${index + 1}`}
                          maxLength={50}
                          value={dept.name}
                          onChange={(e) => updateDepartment(index, { name: e.target.value })}
                          placeholder="Department Name"
                          className="rounded-lg border border-slate-700 bg-obsidian-900 px-2.5 py-1.5 font-semibold text-white sm:col-span-5"
                        />
                        <select
                          aria-label={`Form type for department ${index + 1}`}
                          value={dept.formType}
                          onChange={(e) => {
                            const formType = e.target.value as TicketFormType;
                            updateDepartment(index, {
                              formType,
                              restrictedToHighStaff:
                                formType === 'report-leader' || formType === 'report-admin',
                            });
                          }}
                          className="rounded-lg border border-slate-700 bg-obsidian-900 px-2 py-1.5 text-cyan-200 sm:col-span-4"
                        >
                          <option value="general">General Form (Caawinaad)</option>
                          <option value="report-player">Report Player Form</option>
                          <option value="report-leader">Report Leader Form</option>
                          <option value="report-admin">Report Admin Form</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => removeDepartment(index)}
                          disabled={activeDepartments.length <= 1}
                          aria-label={`Remove ${dept.name}`}
                          className="flex items-center justify-center rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20 disabled:opacity-35 sm:col-span-1"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center">
                        <input
                          type="text"
                          aria-label={`Description for department ${index + 1}`}
                          maxLength={120}
                          value={dept.description}
                          onChange={(e) => updateDepartment(index, { description: e.target.value })}
                          placeholder="Short description shown on the Discord panel"
                          className="flex-1 rounded-lg border border-slate-700 bg-obsidian-900 px-2.5 py-1.5 text-[11px] text-slate-200"
                        />
                        <label className="flex shrink-0 items-center gap-1.5 rounded-lg border border-violet-500/30 bg-violet-500/10 px-2.5 py-1.5 text-[11px] text-violet-200">
                          <input
                            type="checkbox"
                            checked={Boolean(dept.restrictedToHighStaff)}
                            onChange={(e) =>
                              updateDepartment(index, { restrictedToHighStaff: e.target.checked })
                            }
                            className="accent-violet-500"
                          />
                          <ShieldAlert className="h-3 w-3" />
                          <span>Confidential (Senior Staff)</span>
                        </label>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* SUB-TAB 3: MULTIPLE PANELS */}
            {activeSubTab === 'panels' && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-slate-300">
                    Publish separate ticket panels in different channels (e.g. General Support vs
                    Confidential Reports).
                  </p>
                  <button
                    type="button"
                    onClick={addPanel}
                    disabled={(form.panels?.length ?? 0) >= 8}
                    className="inline-flex items-center gap-1 rounded-lg border border-violet-400/45 bg-violet-500/15 px-2.5 py-1.5 text-xs font-semibold text-violet-200 hover:bg-violet-500/25 disabled:opacity-50"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>New Panel</span>
                  </button>
                </div>

                {(form.panels ?? []).length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-700 bg-obsidian-950/60 p-4 text-xs text-slate-400">
                    Using your primary server panel by default. Click <strong>New Panel</strong> to
                    design specialized panels for separate channels.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {(form.panels ?? []).map((panel, idx) => (
                      <div
                        key={panel.id}
                        className="rounded-xl border border-slate-800 bg-obsidian-950/85 p-3.5 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono text-[11px] font-bold text-cyan-300">
                            ID: {panel.id}
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setPreviewPanelId(panel.id);
                                setPreviewStyle(panel.style);
                              }}
                              className="rounded-md border border-cyan-400/40 bg-cyan-500/10 px-2 py-0.5 text-[11px] text-cyan-200 hover:bg-cyan-500/20"
                            >
                              Preview
                            </button>
                            <button
                              type="button"
                              onClick={() => removePanel(idx)}
                              className="rounded-md border border-rose-500/35 bg-rose-500/10 p-1 text-rose-300 hover:bg-rose-500/20"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="mt-2 grid gap-2 sm:grid-cols-2">
                          <input
                            type="text"
                            value={panel.title}
                            onChange={(e) => updatePanel(idx, { title: e.target.value })}
                            placeholder="Panel Title"
                            className="rounded-lg border border-slate-700 bg-obsidian-900 px-2.5 py-1.5 text-white"
                          />
                          <div className="flex gap-2">
                            <select
                              value={panel.style}
                              onChange={(e) =>
                                updatePanel(idx, {
                                  style: e.target.value as 'dropdown' | 'buttons',
                                })
                              }
                              className="flex-1 rounded-lg border border-slate-700 bg-obsidian-900 px-2 py-1.5 text-slate-200"
                            >
                              <option value="dropdown">Dropdown Menu</option>
                              <option value="buttons">Quick Buttons</option>
                            </select>
                            <input
                              type="text"
                              maxLength={7}
                              value={panel.colorHex}
                              onChange={(e) => updatePanel(idx, { colorHex: e.target.value })}
                              className="w-24 rounded-lg border border-slate-700 bg-obsidian-900 px-2 py-1.5 font-mono text-white"
                            />
                          </div>
                        </div>

                        <textarea
                          rows={2}
                          value={panel.description}
                          onChange={(e) => updatePanel(idx, { description: e.target.value })}
                          placeholder="Panel description"
                          className="mt-2 w-full rounded-lg border border-slate-700 bg-obsidian-900 px-2.5 py-1.5 text-[11px] text-slate-200"
                        />

                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {activeDepartments.map((dept) => {
                            const selected = panel.departmentIds.includes(dept.id);
                            return (
                              <button
                                key={dept.id}
                                type="button"
                                onClick={() => {
                                  const nextIds = selected
                                    ? panel.departmentIds.filter((id) => id !== dept.id)
                                    : [...panel.departmentIds, dept.id];
                                  updatePanel(idx, { departmentIds: nextIds });
                                }}
                                className={`rounded-md px-2 py-1 text-[11px] font-medium transition ${
                                  selected
                                    ? 'border border-violet-400/50 bg-violet-500/25 text-white'
                                    : 'border border-slate-800 bg-obsidian-900 text-slate-400'
                                }`}
                              >
                                {dept.emoji} {dept.name}
                              </button>
                            );
                          })}
                        </div>

                        <code className="mt-2.5 block rounded-lg bg-obsidian-900 px-2.5 py-1 font-mono text-[10px] text-emerald-300">
                          /ticket panel panel_id:{panel.id} style:{panel.style}
                        </code>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* SUB-TAB 4: AUTOMATION, FAQ & PRIVACY-GATED AI */}
            {activeSubTab === 'automation' && (
              <div className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="tkt-reminder-hrs"
                      className="block text-xs font-semibold text-slate-300"
                    >
                      Inactivity Reminder (Hours, 0 = Off)
                    </label>
                    <input
                      id="tkt-reminder-hrs"
                      type="number"
                      min={0}
                      max={168}
                      value={form.inactivityReminderHours ?? 0}
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          inactivityReminderHours: Math.max(
                            0,
                            Math.min(168, Number(e.target.value) || 0)
                          ),
                        }))
                      }
                      className="mt-1 w-full rounded-xl border border-slate-700 bg-obsidian-950 px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="tkt-autoclose-hrs"
                      className="block text-xs font-semibold text-slate-300"
                    >
                      Auto-Close After Inactivity (Hours, 0 = Off)
                    </label>
                    <input
                      id="tkt-autoclose-hrs"
                      type="number"
                      min={0}
                      max={336}
                      value={form.autoCloseHours ?? 0}
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          autoCloseHours: Math.max(0, Math.min(336, Number(e.target.value) || 0)),
                        }))
                      }
                      className="mt-1 w-full rounded-xl border border-slate-700 bg-obsidian-950 px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
                    />
                  </div>
                </div>

                {/* FAQ Instant Answers */}
                <div className="space-y-2 rounded-xl border border-slate-800 bg-obsidian-950/75 p-3.5">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-bold text-cyan-200">
                      Instant FAQ Auto-Responder ({form.faqs?.length ?? 0})
                    </p>
                    <button
                      type="button"
                      onClick={addFaq}
                      disabled={(form.faqs?.length ?? 0) >= 12}
                      className="inline-flex items-center gap-1 rounded-md border border-cyan-400/40 bg-cyan-500/10 px-2 py-1 text-[11px] font-semibold text-cyan-200 hover:bg-cyan-500/20"
                    >
                      <Plus className="h-3 w-3" />
                      <span>Add FAQ</span>
                    </button>
                  </div>
                  {(form.faqs ?? []).length === 0 ? (
                    <p className="text-[11px] text-slate-400">
                      Automatically suggest instant answers when a general ticket matches keywords.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {(form.faqs ?? []).map((faq, idx) => (
                        <div
                          key={faq.id}
                          className="space-y-1.5 rounded-lg border border-slate-800 bg-obsidian-900/90 p-2.5 text-xs"
                        >
                          <div className="flex gap-2">
                            <input
                              type="text"
                              value={faq.trigger}
                              onChange={(e) => updateFaq(idx, { trigger: e.target.value })}
                              placeholder="Keywords (comma-separated)"
                              className="w-44 rounded-md border border-slate-700 bg-obsidian-950 px-2 py-1 font-mono text-[11px] text-cyan-200"
                            />
                            <input
                              type="text"
                              value={faq.question}
                              onChange={(e) => updateFaq(idx, { question: e.target.value })}
                              placeholder="FAQ Title / Question"
                              className="flex-1 rounded-md border border-slate-700 bg-obsidian-950 px-2 py-1 text-[11px] text-white"
                            />
                            <button
                              type="button"
                              onClick={() => removeFaq(idx)}
                              className="rounded-md border border-rose-500/35 px-1.5 text-rose-300"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                          <textarea
                            rows={2}
                            value={faq.answer}
                            onChange={(e) => updateFaq(idx, { answer: e.target.value })}
                            placeholder="Instant answer shown inside matching general tickets"
                            className="w-full rounded-md border border-slate-700 bg-obsidian-950 px-2 py-1 text-[11px] text-slate-200"
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Privacy-Gated Optional AI Assist */}
                <div className="space-y-2.5 rounded-xl border border-violet-500/35 bg-violet-950/20 p-3.5 text-xs">
                  <div className="flex items-center gap-2 font-bold text-violet-200">
                    <Bot className="h-4 w-4 text-violet-400" />
                    <span>Optional Staff AI Assist (Privacy-First · Off by Default)</span>
                  </div>
                  <p className="text-[11px] leading-relaxed text-slate-300">
                    Adds an ephemeral staff-only <strong>AI Assist</strong> button on general
                    support tickets to draft concise reply suggestions.{' '}
                    <strong className="text-amber-300">
                      Never runs on Report Player, Report Leader, or Report Admin tickets.
                    </strong>
                  </p>
                  <label className="flex items-start gap-2 text-[11px] text-slate-200">
                    <input
                      type="checkbox"
                      checked={Boolean(form.aiAssistConsentAccepted)}
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          aiAssistConsentAccepted: e.target.checked,
                          aiAssistEnabled: e.target.checked ? f.aiAssistEnabled : false,
                        }))
                      }
                      className="mt-0.5 accent-cyan-400"
                    />
                    <span>
                      I explicitly consent to sending general ticket subjects/descriptions (never
                      report tickets) to the configured AI provider when staff click AI Assist.
                    </span>
                  </label>
                  <label className="flex items-center justify-between rounded-lg border border-slate-800 bg-obsidian-950/80 px-3 py-2 text-xs">
                    <span className="font-semibold text-white">Enable Staff AI Assist Button</span>
                    <input
                      type="checkbox"
                      disabled={!form.aiAssistConsentAccepted}
                      checked={Boolean(form.aiAssistEnabled && form.aiAssistConsentAccepted)}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, aiAssistEnabled: e.target.checked }))
                      }
                      className="h-4 w-4 accent-violet-500 disabled:opacity-40"
                    />
                  </label>
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/80 pt-3">
            <span className="text-[11px] text-slate-400">
              All changes sync immediately to your live Discord bot.
            </span>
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

        {/* Right: Futuristic Live Discord Preview + Guided Setup Checklist */}
        <aside className="glass-panel flex flex-col justify-between gap-4 border-cyan-500/25 p-5 sm:p-6 xl:col-span-5">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-cyan-300">
                <Sparkles className="h-4 w-4" />
                <h4 className="font-display text-sm font-bold uppercase tracking-wider text-white">
                  Live Discord Preview
                </h4>
              </div>
              <div className="flex items-center gap-1.5">
                {(form.panels?.length ?? 0) > 0 && (
                  <select
                    aria-label="Preview panel selector"
                    value={previewPanelId}
                    onChange={(e) => setPreviewPanelId(e.target.value)}
                    className="rounded-lg border border-slate-800 bg-obsidian-950 px-2 py-1 text-[10px] text-cyan-200"
                  >
                    <option value="default">Primary Panel</option>
                    {(form.panels ?? []).map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                )}
                <div className="flex rounded-lg border border-slate-800 bg-obsidian-950 p-0.5 text-[10px]">
                  <button
                    type="button"
                    onClick={() => setPreviewStyle('dropdown')}
                    className={`rounded-md px-2 py-1 font-semibold transition ${
                      previewStyle === 'dropdown'
                        ? 'bg-gradient-to-r from-violet-500 to-cyan-400 text-slate-950'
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
                        ? 'bg-gradient-to-r from-violet-500 to-cyan-400 text-slate-950'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Buttons
                  </button>
                </div>
              </div>
            </div>

            {/* Simulated Discord Message */}
            <div className="mt-4 rounded-2xl border border-slate-800 bg-[#14161f] p-4 shadow-xl">
              <div className="flex items-center gap-2">
                <div className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-cyan-400 text-[11px] font-bold text-slate-950">
                  CT
                </div>
                <span className="text-xs font-bold text-white">CARDOSO TICKETS</span>
                <span className="rounded bg-[#5865f2] px-1.5 py-0.5 text-[9px] font-bold uppercase text-white">
                  APP
                </span>
                <span className="text-[10px] text-slate-400">Today</span>
              </div>

              <div
                className="mt-2.5 rounded-r-xl border-l-4 bg-[#1e2130] p-3.5 text-xs"
                style={{ borderLeftColor: previewAccentHex }}
              >
                <p className="text-[10px] font-semibold uppercase tracking-wide text-cyan-300">
                  🛡️ {guildName} · Professional Support System
                </p>
                <p className="mt-1 font-display text-sm font-bold text-white">
                  🎫 {previewTitle}
                </p>
                <p className="mt-1.5 leading-relaxed text-slate-300">{previewDescription}</p>

                <div className="mt-3 space-y-1.5">
                  <p className="text-[11px] font-bold text-white">Available Departments</p>
                  {effectivePreviewDepartments.map((dept) => (
                    <div
                      key={dept.id}
                      className="flex items-start justify-between gap-2 text-[11px] text-slate-300"
                    >
                      <span>
                        {dept.emoji} <strong className="text-white">{dept.name}</strong> —{' '}
                        <span className="text-slate-400">{dept.description}</span>
                      </span>
                      {dept.restrictedToHighStaff && (
                        <span className="shrink-0 rounded bg-violet-500/20 px-1.5 py-0.5 text-[9px] font-semibold text-violet-200">
                          PRIVATE
                        </span>
                      )}
                    </div>
                  ))}
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2 border-t border-slate-700/60 pt-2.5 text-[10px]">
                  <div>
                    <p className="font-bold text-white">🔒 Private &amp; Secure</p>
                    <p className="text-slate-400">Dedicated encrypted channel</p>
                  </div>
                  <div>
                    <p className="font-bold text-white">⚡ Smart Routing</p>
                    <p className="text-slate-400">Max {form.maxOpenPerUser} open / member</p>
                  </div>
                </div>
                <p className="mt-2 text-[9px] text-slate-500">
                  CARDOSO TICKETS · Support Made Simple. Communities Made Stronger.
                </p>
              </div>

              {/* Interactive component preview */}
              <div className="mt-2.5">
                {previewStyle === 'dropdown' ? (
                  <div className="flex items-center justify-between rounded-lg border border-slate-700 bg-[#0f111a] px-3 py-2 text-[11px] text-slate-300">
                    <span>🎫 Choose a support department to open a ticket...</span>
                    <span>▾</span>
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {effectivePreviewDepartments.slice(0, 5).map((dept) => (
                      <span
                        key={dept.id}
                        className="inline-flex items-center gap-1 rounded-md bg-violet-600 px-2.5 py-1 text-[11px] font-semibold text-white"
                      >
                        <span>{dept.emoji}</span>
                        <span>{dept.name}</span>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Guided Setup Readiness + Quick Commands */}
          <div className="space-y-2.5 rounded-xl border border-slate-800 bg-obsidian-950/90 p-3.5 text-[11px] text-slate-300">
            <p className="font-semibold text-cyan-200">Guided Setup Checklist</p>
            <div className="grid grid-cols-2 gap-1.5">
              {setupChecklist.map((step) => (
                <div key={step.label} className="flex items-center gap-1.5 text-[10px]">
                  <span
                    className={`h-2 w-2 rounded-full ${
                      step.done ? 'bg-emerald-400' : 'bg-slate-600'
                    }`}
                  />
                  <span className={step.done ? 'text-slate-200' : 'text-slate-500'}>
                    {step.label}
                  </span>
                </div>
              ))}
            </div>
            <div className="border-t border-slate-800 pt-2">
              <p className="font-semibold text-violet-200">Publish in Discord (1 Command):</p>
              <code className="mt-1 block rounded-lg bg-obsidian-900 px-2.5 py-1.5 font-mono text-[11px] text-emerald-300">
                {activePreviewPanel
                  ? `/ticket panel panel_id:${activePreviewPanel.id} style:${previewStyle}`
                  : `/ticket panel style:${previewStyle}`}
              </code>
            </div>
          </div>
        </aside>
      </div>

      {/* Live Support Ticket Queue + Staff Notes + Audit Log + Archived Transcript Viewer */}
      <section className="glass-panel border-violet-500/20 p-5 sm:p-6">
        <div className="flex flex-col justify-between gap-3 md:flex-row md:items-center">
          <div>
            <h3 className="flex items-center gap-2 font-display text-xl font-bold text-white">
              <Ticket className="h-5 w-5 text-violet-400" />
              <span>Live Support Tickets ({visibleTickets.length})</span>
            </h3>
            <p className="mt-0.5 text-xs text-slate-400">
              Real-time PostgreSQL queue synced with Discord. Manage statuses, transfer
              departments, add staff-only notes, and inspect transcripts.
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
                placeholder="Search #0001, ID, user..."
                className="w-48 rounded-lg border border-slate-700 bg-obsidian-950 py-1.5 pl-8 pr-2.5 text-xs text-white placeholder:text-slate-500 focus:border-violet-400 focus:outline-none"
              />
            </div>

            {(['ALL', 'OPEN', 'CLAIMED', 'PENDING', 'CLOSED'] as const).map((pill) => (
              <button
                key={pill}
                type="button"
                onClick={() => setStatusFilter(pill)}
                className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition ${
                  statusFilter === pill
                    ? 'bg-gradient-to-r from-violet-500 to-cyan-400 text-slate-950'
                    : 'border border-slate-800 bg-obsidian-950 text-slate-300 hover:border-violet-400/45'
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
            <code className="text-cyan-300">/ticket panel</code> or run{' '}
            <code className="text-violet-300">/ticket test</code> in Discord.
          </p>
        ) : (
          <div className="mt-4 space-y-3">
            {visibleTickets.map((tkt) => {
              const prio: TicketPriority = tkt.priority ?? 'NORMAL';
              const isBusy = busyTicketId === tkt.id;
              const hasTranscript = Array.isArray(tkt.transcript) && tkt.transcript.length > 0;
              const notesCount = tkt.staffNotes?.length ?? 0;
              const auditCount = tkt.activityLog?.length ?? 0;
              const isDrawerOpen = openDrawer?.ticketId === tkt.id;

              return (
                <div
                  key={tkt.id}
                  className="rounded-xl border border-slate-800 bg-obsidian-950/90 p-4 text-xs transition hover:border-violet-500/35"
                >
                  <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-start">
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        {tkt.ticketNumber ? (
                          <span className="rounded bg-violet-500/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-violet-200">
                            #{String(tkt.ticketNumber).padStart(4, '0')}
                          </span>
                        ) : null}
                        <span className="font-mono font-bold text-cyan-300">{tkt.id}</span>
                        <span
                          className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-bold ${
                            STATUS_BADGE_STYLES[tkt.status] ?? STATUS_BADGE_STYLES.OPEN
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
                      {tkt.reportedTarget && (
                        <div className="flex flex-wrap items-center gap-2 text-[11px]">
                          <span className="rounded-md border border-rose-500/35 bg-rose-500/10 px-2 py-0.5 font-medium text-rose-200">
                            Reported: {tkt.reportedTarget}
                          </span>
                          {tkt.reportReason && (
                            <span className="text-slate-300">Reason: {tkt.reportReason}</span>
                          )}
                          {tkt.evidenceUrl && (
                            <span className="font-mono text-cyan-300">
                              Evidence: {tkt.evidenceUrl}
                            </span>
                          )}
                        </div>
                      )}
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
                        <span>
                          Staff:{' '}
                          <span className="text-cyan-200">
                            {tkt.assigneeUsername || tkt.assigneeDiscordId || 'Unassigned'}
                          </span>
                        </span>
                        <span>Opened: {tkt.createdAt.slice(0, 16).replace('T', ' ')}</span>
                        {tkt.closeReason && <span>Close reason: {tkt.closeReason}</span>}
                      </div>
                    </div>

                    {/* Ticket Staff Controls */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <select
                        aria-label={`Priority for ${tkt.id}`}
                        disabled={isBusy}
                        value={prio}
                        onChange={(e) =>
                          void handleTicketAction(tkt.id, 'priority', {
                            priority: e.target.value as TicketPriority,
                          })
                        }
                        className="rounded-lg border border-slate-700 bg-obsidian-900 px-2 py-1 text-[11px] text-white"
                      >
                        <option value="LOW">LOW</option>
                        <option value="NORMAL">NORMAL</option>
                        <option value="HIGH">HIGH</option>
                        <option value="URGENT">URGENT</option>
                      </select>

                      {tkt.status !== 'CLOSED' && activeDepartments.length > 1 && (
                        <select
                          aria-label={`Transfer department for ${tkt.id}`}
                          disabled={isBusy}
                          value={tkt.department}
                          onChange={(e) =>
                            void handleTicketAction(tkt.id, 'transfer', {
                              department: e.target.value,
                            })
                          }
                          className="rounded-lg border border-slate-700 bg-obsidian-900 px-2 py-1 text-[11px] text-slate-200"
                        >
                          {activeDepartments.map((d) => (
                            <option key={d.id} value={d.name}>
                              → {d.name}
                            </option>
                          ))}
                        </select>
                      )}

                      {tkt.status === 'CLAIMED' && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleTicketAction(tkt.id, 'unclaim')}
                          className="rounded-lg border border-slate-700 bg-obsidian-900 px-2 py-1 text-[11px] font-semibold text-slate-200 hover:border-violet-400"
                        >
                          Unclaim
                        </button>
                      )}

                      {(tkt.status === 'OPEN' || tkt.status === 'CLAIMED') && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleTicketAction(tkt.id, 'pending')}
                          className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-2 py-1 text-[11px] font-semibold text-amber-200 hover:bg-amber-500/20"
                        >
                          Pending
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() =>
                          setOpenDrawer(
                            isDrawerOpen && openDrawer.mode === 'notes'
                              ? null
                              : { ticketId: tkt.id, mode: 'notes' }
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-violet-400/40 bg-violet-500/10 px-2 py-1 text-[11px] font-semibold text-violet-200 hover:bg-violet-500/20"
                      >
                        <StickyNote className="h-3 w-3" />
                        <span>Notes ({notesCount})</span>
                      </button>

                      {auditCount > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setOpenDrawer(
                              isDrawerOpen && openDrawer.mode === 'audit'
                                ? null
                                : { ticketId: tkt.id, mode: 'audit' }
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-obsidian-900 px-2 py-1 text-[11px] font-semibold text-slate-300 hover:border-cyan-400"
                        >
                          <History className="h-3 w-3" />
                          <span>Log ({auditCount})</span>
                        </button>
                      )}

                      {hasTranscript && (
                        <button
                          type="button"
                          onClick={() =>
                            setOpenDrawer(
                              isDrawerOpen && openDrawer.mode === 'transcript'
                                ? null
                                : { ticketId: tkt.id, mode: 'transcript' }
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/40 bg-cyan-400/10 px-2.5 py-1 text-[11px] font-semibold text-cyan-200 hover:bg-cyan-400/20"
                        >
                          <FileText className="h-3 w-3" />
                          <span>
                            {isDrawerOpen && openDrawer.mode === 'transcript'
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

                  {/* Drawer 1: Staff-Only Private Notes */}
                  {isDrawerOpen && openDrawer.mode === 'notes' && (
                    <div className="mt-3 space-y-2 rounded-xl border border-violet-500/30 bg-obsidian-900/90 p-3">
                      <p className="text-[11px] font-semibold text-violet-200">
                        🔒 Staff-Only Internal Notes (Hidden from ticket creator)
                      </p>
                      {(tkt.staffNotes ?? []).length === 0 ? (
                        <p className="text-[11px] text-slate-400">
                          No internal staff notes on this ticket yet.
                        </p>
                      ) : (
                        <div className="max-h-48 space-y-1.5 overflow-y-auto">
                          {(tkt.staffNotes ?? []).map((note) => (
                            <div
                              key={note.id}
                              className="rounded-lg border border-slate-800 bg-obsidian-950/90 px-3 py-2"
                            >
                              <div className="flex items-center justify-between text-[10px]">
                                <span className="font-semibold text-violet-200">
                                  {note.authorUsername || note.authorDiscordId}
                                </span>
                                <span className="font-mono text-slate-500">
                                  {note.createdAt.slice(0, 19).replace('T', ' ')}
                                </span>
                              </div>
                              <p className="mt-1 whitespace-pre-wrap text-xs text-slate-200">
                                {note.content}
                              </p>
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="flex gap-2 pt-1">
                        <input
                          type="text"
                          aria-label={`Add staff note for ${tkt.id}`}
                          maxLength={600}
                          value={noteDrafts[tkt.id] ?? ''}
                          onChange={(e) =>
                            setNoteDrafts((prev) => ({ ...prev, [tkt.id]: e.target.value }))
                          }
                          placeholder="Write private staff note..."
                          className="flex-1 rounded-lg border border-slate-700 bg-obsidian-950 px-2.5 py-1.5 text-xs text-white focus:border-violet-400 focus:outline-none"
                        />
                        <button
                          type="button"
                          disabled={isBusy || !(noteDrafts[tkt.id] ?? '').trim()}
                          onClick={() =>
                            void handleTicketAction(tkt.id, 'note', {
                              noteText: (noteDrafts[tkt.id] ?? '').trim(),
                            })
                          }
                          className="inline-flex items-center gap-1 rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-50"
                        >
                          <MessageSquarePlus className="h-3.5 w-3.5" />
                          <span>Add Note</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Drawer 2: Ticket Audit Activity Log */}
                  {isDrawerOpen && openDrawer.mode === 'audit' && (
                    <div className="mt-3 max-h-56 space-y-1.5 overflow-y-auto rounded-xl border border-slate-800 bg-obsidian-900/90 p-3">
                      <p className="text-[11px] font-semibold text-cyan-300">
                        Activity Audit Timeline — {tkt.id}
                      </p>
                      {(tkt.activityLog ?? []).map((entry, aIdx) => (
                        <div
                          key={`${tkt.id}-act-${aIdx}`}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800/80 bg-obsidian-950/90 px-3 py-1.5 text-[11px]"
                        >
                          <div>
                            <span className="mr-2 rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-cyan-300">
                              {entry.action}
                            </span>
                            <span className="text-slate-200">{entry.detail}</span>
                            <span className="ml-2 text-slate-500">
                              by {entry.actorUsername || entry.actorDiscordId}
                            </span>
                          </div>
                          <span className="font-mono text-[10px] text-slate-500">
                            {entry.createdAt.slice(0, 19).replace('T', ' ')}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Drawer 3: Inline Archived Transcript Reader */}
                  {isDrawerOpen && openDrawer.mode === 'transcript' && hasTranscript && (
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
                          {Array.isArray(msg.attachments) && msg.attachments.length > 0 && (
                            <div className="mt-1.5 flex flex-wrap gap-2">
                              {msg.attachments.map((att, aIdx) => (
                                <a
                                  key={`${idx}-att-${aIdx}`}
                                  href={att}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="rounded bg-cyan-500/10 px-2 py-0.5 font-mono text-[10px] text-cyan-300 underline"
                                >
                                  📎 Attachment {aIdx + 1}
                                </a>
                              ))}
                            </div>
                          )}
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
