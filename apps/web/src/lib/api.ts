import {
  CARDOSO_BOTS,
  DEVELOPMENT_PHASES,
  FREE_FIRST_MATRIX,
  getBotBySlug,
  type ActiveSessionInfo,
  type AdminEventSeverity,
  type AdminLogsResponse,
  type AdminOverviewResponse,
  type AdminServerSummary,
  type AdminSystemDiagnosticsResponse,
  type AdminUserSummary,
  type AiChatTestResponse,
  type AiEngineStatusResponse,
  type AiPersonalityId,
  type AuthSessionResponse,
  type AuthUser,
  type BotDefinition,
  type ConnectedServersResponse,
  type CustomerDashboardOverviewResponse,
  type GuildActivityOverviewResponse,
  type GuildAiSettingsInput,
  type GuildAnalyticsResponse,
  type GuildBotConfigsResponse,
  type GuildTicketsOverviewResponse,
  type ModerationLogEntry,
  type PlatformEngineStatusResponse,
  type PlatformStatusResponse,
  type ServerBotModuleState,
  type SupportInquiryInput,
  type SupportInquiryReceipt,
  type TicketPriority,
  type TicketRecordSummary,
  type TicketSettingsInput,
  type UpdateBotConfigInput,
  type UserRole,
  type VoiceSystemStatusResponse,
} from '@cardoso/shared';

export interface BotsApiResult {
  bots: BotDefinition[];
  source: 'api' | 'local-catalog';
}

export interface SingleBotApiResult {
  bot: BotDefinition | null;
  source: 'api' | 'local-catalog';
}

export interface PlatformApiResult {
  data: PlatformStatusResponse;
  apiReachable: boolean;
}

function buildFallbackPlatformStatus(): PlatformStatusResponse {
  return {
    brand: 'CARDOSO BOTS',
    tagline: 'Intelligence That Brings Communities Together.',
    version: '0.6.0',
    currentPhase: 6,
    environment: 'static-preview',
    apiStatus: 'online',
    totalBotsCataloged: CARDOSO_BOTS.length,
    phases: [...DEVELOPMENT_PHASES],
    freeFirstMatrix: [...FREE_FIRST_MATRIX],
    timestamp: new Date().toISOString(),
  };
}

export async function fetchBots(params?: {
  category?: string;
  search?: string;
  resource?: string;
}): Promise<BotsApiResult> {
  const query = new URLSearchParams();
  if (params?.category && params.category !== 'all') query.set('category', params.category);
  if (params?.search?.trim()) query.set('search', params.search.trim());
  if (params?.resource && params.resource !== 'all') query.set('resource', params.resource);

  const queryString = query.toString();
  const url = queryString ? `/api/bots?${queryString}` : '/api/bots';

  try {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const payload = (await response.json()) as { bots: BotDefinition[] };
    return { bots: payload.bots, source: 'api' };
  } catch {
    const searchLower = params?.search?.trim().toLowerCase() ?? '';
    const filtered = CARDOSO_BOTS.filter((bot) => {
      if (params?.category && params.category !== 'all' && bot.category !== params.category) {
        return false;
      }
      if (params?.resource && params.resource !== 'all' && bot.resourceProfile !== params.resource) {
        return false;
      }
      if (searchLower) {
        const text = [
          bot.name,
          bot.shortTagline,
          bot.summary,
          bot.categoryLabel,
          ...bot.languages,
          ...bot.capabilities,
          ...bot.commands.map((c) => `${c.name} ${c.description}`),
        ]
          .join(' ')
          .toLowerCase();
        return text.includes(searchLower);
      }
      return true;
    });

    return { bots: [...filtered], source: 'local-catalog' };
  }
}

export async function fetchBotBySlug(slug: string): Promise<SingleBotApiResult> {
  try {
    const response = await fetch(`/api/bots/${encodeURIComponent(slug)}`);
    if (response.status === 404) {
      return { bot: null, source: 'api' };
    }
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const payload = (await response.json()) as { bot: BotDefinition };
    return { bot: payload.bot, source: 'api' };
  } catch {
    return { bot: getBotBySlug(slug) ?? null, source: 'local-catalog' };
  }
}

export async function fetchPlatformStatus(): Promise<PlatformApiResult> {
  try {
    const response = await fetch('/api/platform/status');
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const data = (await response.json()) as PlatformStatusResponse;
    return { data, apiReachable: true };
  } catch {
    return { data: buildFallbackPlatformStatus(), apiReachable: false };
  }
}

export async function submitSupportInquiry(
  input: SupportInquiryInput
): Promise<SupportInquiryReceipt> {
  const response = await fetch('/api/support/inquiries', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(input),
  });

  const body = (await response.json().catch(() => ({}))) as {
    error?: string;
    details?: Record<string, string[]>;
  } & Partial<SupportInquiryReceipt>;

  if (!response.ok) {
    const firstFieldError = body.details
      ? Object.values(body.details)
          .flat()
          .find(Boolean)
      : undefined;
    throw new Error(firstFieldError ?? body.error ?? 'Unable to submit support inquiry right now.');
  }

  return body as SupportInquiryReceipt;
}

function extractApiError(
  body: { error?: string; details?: Record<string, string[]> },
  fallback: string
): string {
  const firstFieldError = body.details
    ? Object.values(body.details)
        .flat()
        .find(Boolean)
    : undefined;
  return firstFieldError ?? body.error ?? fallback;
}

export async function fetchAuthMe(): Promise<AuthSessionResponse> {
  const response = await fetch('/api/auth/me', {
    credentials: 'include',
  });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  return (await response.json()) as AuthSessionResponse;
}

export async function registerAccount(input: {
  displayName: string;
  email: string;
  password: string;
}): Promise<{ user: AuthUser; sessionExpiresAt: string }> {
  const response = await fetch('/api/auth/register', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  const body = (await response.json().catch(() => ({}))) as {
    user?: AuthUser;
    sessionExpiresAt?: string;
    error?: string;
    details?: Record<string, string[]>;
  };

  if (!response.ok || !body.user) {
    throw new Error(extractApiError(body, 'Unable to create your account right now.'));
  }

  return {
    user: body.user,
    sessionExpiresAt: body.sessionExpiresAt ?? '',
  };
}

export async function loginAccount(input: {
  email: string;
  password: string;
}): Promise<{ user: AuthUser; sessionExpiresAt: string }> {
  const response = await fetch('/api/auth/login', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  const body = (await response.json().catch(() => ({}))) as {
    user?: AuthUser;
    sessionExpiresAt?: string;
    error?: string;
    details?: Record<string, string[]>;
  };

  if (!response.ok || !body.user) {
    throw new Error(extractApiError(body, 'Unable to sign in right now.'));
  }

  return {
    user: body.user,
    sessionExpiresAt: body.sessionExpiresAt ?? '',
  };
}

export async function logoutAccount(): Promise<void> {
  await fetch('/api/auth/logout', {
    method: 'POST',
    credentials: 'include',
  });
}

export async function logoutAllSessions(): Promise<void> {
  const response = await fetch('/api/auth/logout-all', {
    method: 'POST',
    credentials: 'include',
  });
  if (!response.ok) {
    throw new Error('Unable to revoke all sessions.');
  }
}

export async function fetchActiveSessions(): Promise<ActiveSessionInfo[]> {
  const response = await fetch('/api/auth/sessions', {
    credentials: 'include',
  });
  if (!response.ok) {
    throw new Error('Unable to load active sessions.');
  }
  const body = (await response.json()) as { sessions: ActiveSessionInfo[] };
  return body.sessions;
}

export async function disconnectDiscordAccount(): Promise<AuthUser> {
  const response = await fetch('/api/auth/discord/disconnect', {
    method: 'POST',
    credentials: 'include',
  });
  const body = (await response.json().catch(() => ({}))) as {
    user?: AuthUser;
    error?: string;
  };
  if (!response.ok || !body.user) {
    throw new Error(body.error ?? 'Unable to disconnect Discord account.');
  }
  return body.user;
}

export async function fetchConnectedServers(): Promise<ConnectedServersResponse> {
  const response = await fetch('/api/servers', {
    credentials: 'include',
  });
  const body = (await response.json().catch(() => ({}))) as Partial<ConnectedServersResponse> & {
    error?: string;
  };
  if (!response.ok) {
    throw new Error(body.error ?? 'Unable to load connected Discord servers.');
  }
  return {
    discordConnected: Boolean(body.discordConnected),
    guilds: body.guilds ?? [],
    syncedAt: body.syncedAt ?? null,
  };
}

export async function syncConnectedServers(): Promise<ConnectedServersResponse> {
  const response = await fetch('/api/servers/sync', {
    method: 'POST',
    credentials: 'include',
  });
  const body = (await response.json().catch(() => ({}))) as Partial<ConnectedServersResponse> & {
    error?: string;
  };
  if (!response.ok) {
    throw new Error(body.error ?? 'Unable to sync servers from Discord.');
  }
  return {
    discordConnected: Boolean(body.discordConnected),
    guilds: body.guilds ?? [],
    syncedAt: body.syncedAt ?? null,
  };
}

export async function fetchPlatformEngineStatus(): Promise<PlatformEngineStatusResponse | null> {
  try {
    const response = await fetch('/api/platform/engine', {
      credentials: 'include',
    });
    if (!response.ok) return null;
    const data = (await response.json()) as Partial<PlatformEngineStatusResponse>;
    if (typeof data.storageEngine !== 'string' || !Array.isArray(data.jobs)) {
      return null;
    }
    return data as PlatformEngineStatusResponse;
  } catch {
    return null;
  }
}

export async function fetchGuildBotConfigs(guildId: string): Promise<GuildBotConfigsResponse> {
  const response = await fetch(`/api/servers/${encodeURIComponent(guildId)}/bots`, {
    credentials: 'include',
  });
  const body = (await response.json().catch(() => ({}))) as Partial<GuildBotConfigsResponse> & {
    error?: string;
  };
  if (!response.ok || !body.modules) {
    throw new Error(body.error ?? 'Unable to load server bot modules.');
  }
  return body as GuildBotConfigsResponse;
}

export async function updateGuildBotConfig(
  guildId: string,
  botId: string,
  input: UpdateBotConfigInput
): Promise<ServerBotModuleState> {
  const response = await fetch(
    `/api/servers/${encodeURIComponent(guildId)}/bots/${encodeURIComponent(botId)}`,
    {
      method: 'PUT',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    }
  );
  const body = (await response.json().catch(() => ({}))) as {
    module?: ServerBotModuleState;
    error?: string;
    details?: Record<string, string[]>;
  };
  if (!response.ok || !body.module) {
    throw new Error(extractApiError(body, 'Unable to save bot module settings.'));
  }
  return body.module;
}

export async function fetchAiEngineStatus(): Promise<AiEngineStatusResponse | null> {
  try {
    const response = await fetch('/api/ai/status', {
      credentials: 'include',
    });
    if (!response.ok) return null;
    const data = (await response.json()) as Partial<AiEngineStatusResponse>;
    if (!Array.isArray(data.providers)) return null;
    return data as AiEngineStatusResponse;
  } catch {
    return null;
  }
}

export async function sendAiChatTest(input: {
  prompt: string;
  personality: AiPersonalityId;
}): Promise<AiChatTestResponse> {
  const response = await fetch('/api/ai/chat', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  const body = (await response.json().catch(() => ({}))) as Partial<AiChatTestResponse> & {
    error?: string;
    details?: Record<string, string[]>;
  };
  if (!response.ok || !body.reply) {
    throw new Error(extractApiError(body, 'Central AI Engine could not respond right now.'));
  }
  return body as AiChatTestResponse;
}

export async function fetchVoiceSystemStatus(): Promise<VoiceSystemStatusResponse | null> {
  try {
    const response = await fetch('/api/voice/status', {
      credentials: 'include',
    });
    if (!response.ok) return null;
    const data = (await response.json()) as Partial<VoiceSystemStatusResponse>;
    if (!Array.isArray(data.binaries)) return null;
    return data as VoiceSystemStatusResponse;
  } catch {
    return null;
  }
}

export async function fetchCustomerDashboardOverview(): Promise<CustomerDashboardOverviewResponse> {
  const response = await fetch('/api/dashboard/overview', {
    credentials: 'include',
  });
  const body = (await response.json().catch(() => ({}))) as Partial<CustomerDashboardOverviewResponse> & {
    error?: string;
  };
  if (!response.ok || !body.totals) {
    throw new Error(body.error ?? 'Unable to load Customer Dashboard overview.');
  }
  return body as CustomerDashboardOverviewResponse;
}

export async function fetchGuildAnalytics(
  guildId: string,
  days: 7 | 30 = 7
): Promise<GuildAnalyticsResponse> {
  const response = await fetch(
    `/api/dashboard/servers/${encodeURIComponent(guildId)}/analytics?days=${days}`,
    { credentials: 'include' }
  );
  const body = (await response.json().catch(() => ({}))) as Partial<GuildAnalyticsResponse> & {
    error?: string;
  };
  if (!response.ok || !body.summary) {
    throw new Error(body.error ?? 'Unable to load server analytics.');
  }
  return body as GuildAnalyticsResponse;
}

export async function saveGuildAiSettings(
  guildId: string,
  input: GuildAiSettingsInput
): Promise<ServerBotModuleState> {
  const response = await fetch(
    `/api/dashboard/servers/${encodeURIComponent(guildId)}/ai-settings`,
    {
      method: 'PUT',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    }
  );
  const body = (await response.json().catch(() => ({}))) as {
    module?: ServerBotModuleState;
    error?: string;
    details?: Record<string, string[]>;
  };
  if (!response.ok || !body.module) {
    throw new Error(extractApiError(body, 'Unable to save server AI settings.'));
  }
  return body.module;
}

export async function fetchGuildModerationLogs(
  guildId: string,
  action = 'ALL'
): Promise<ModerationLogEntry[]> {
  const response = await fetch(
    `/api/dashboard/servers/${encodeURIComponent(guildId)}/moderation-logs?action=${encodeURIComponent(action)}`,
    { credentials: 'include' }
  );
  const body = (await response.json().catch(() => ({}))) as {
    logs?: ModerationLogEntry[];
    error?: string;
  };
  if (!response.ok || !Array.isArray(body.logs)) {
    throw new Error(body.error ?? 'Unable to load moderation logs.');
  }
  return body.logs;
}

export async function purgeGuildModerationLogs(
  guildId: string
): Promise<{ deletedCount: number; message: string }> {
  const response = await fetch(
    `/api/dashboard/servers/${encodeURIComponent(guildId)}/moderation-logs`,
    {
      method: 'DELETE',
      credentials: 'include',
    }
  );
  const body = (await response.json().catch(() => ({}))) as {
    deletedCount?: number;
    message?: string;
    error?: string;
  };
  if (!response.ok) {
    throw new Error(body.error ?? 'Unable to purge moderation logs.');
  }
  return {
    deletedCount: body.deletedCount ?? 0,
    message: body.message ?? 'Moderation logs purged.',
  };
}

export async function fetchGuildActivityOverview(
  guildId: string
): Promise<GuildActivityOverviewResponse> {
  const response = await fetch(`/api/servers/${encodeURIComponent(guildId)}/activity`, {
    credentials: 'include',
  });
  const body = (await response.json().catch(() => ({}))) as Partial<GuildActivityOverviewResponse> & {
    error?: string;
  };
  if (!response.ok || !Array.isArray(body.tickets)) {
    throw new Error(body.error ?? 'Unable to load server activity.');
  }
  return body as GuildActivityOverviewResponse;
}

export async function fetchAdminOverview(): Promise<AdminOverviewResponse> {
  const response = await fetch('/api/admin/overview', { credentials: 'include' });
  const body = (await response.json().catch(() => ({}))) as Partial<AdminOverviewResponse> & {
    error?: string;
  };
  if (!response.ok || !body.totals) {
    throw new Error(body.error ?? 'Unable to load admin overview.');
  }
  return body as AdminOverviewResponse;
}

export async function fetchAdminUsers(): Promise<AdminUserSummary[]> {
  const response = await fetch('/api/admin/users', { credentials: 'include' });
  const body = (await response.json().catch(() => ({}))) as {
    users?: AdminUserSummary[];
    error?: string;
  };
  if (!response.ok || !Array.isArray(body.users)) {
    throw new Error(body.error ?? 'Unable to load platform users.');
  }
  return body.users;
}

export async function updateAdminUserRole(
  userId: string,
  role: UserRole
): Promise<{ user: AuthUser; message: string }> {
  const response = await fetch(`/api/admin/users/${encodeURIComponent(userId)}/role`, {
    method: 'PATCH',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ role }),
  });
  const body = (await response.json().catch(() => ({}))) as {
    user?: AuthUser;
    message?: string;
    error?: string;
  };
  if (!response.ok || !body.user) {
    throw new Error(body.error ?? 'Unable to update user role.');
  }
  return { user: body.user, message: body.message ?? 'Role updated.' };
}

export async function revokeAdminUserSessions(
  userId: string
): Promise<{ revokedCount: number; message: string }> {
  const response = await fetch(`/api/admin/users/${encodeURIComponent(userId)}/sessions`, {
    method: 'DELETE',
    credentials: 'include',
  });
  const body = (await response.json().catch(() => ({}))) as {
    revokedCount?: number;
    message?: string;
    error?: string;
  };
  if (!response.ok) {
    throw new Error(body.error ?? 'Unable to revoke user sessions.');
  }
  return {
    revokedCount: body.revokedCount ?? 0,
    message: body.message ?? 'User sessions revoked.',
  };
}

export async function fetchAdminServers(): Promise<AdminServerSummary[]> {
  const response = await fetch('/api/admin/servers', { credentials: 'include' });
  const body = (await response.json().catch(() => ({}))) as {
    servers?: AdminServerSummary[];
    error?: string;
  };
  if (!response.ok || !Array.isArray(body.servers)) {
    throw new Error(body.error ?? 'Unable to load server fleet.');
  }
  return body.servers;
}

export async function fetchAdminServerBots(
  guildId: string
): Promise<{ guildId: string; modules: ServerBotModuleState[] }> {
  const response = await fetch(`/api/admin/servers/${encodeURIComponent(guildId)}/bots`, {
    credentials: 'include',
  });
  const body = (await response.json().catch(() => ({}))) as {
    guildId?: string;
    modules?: ServerBotModuleState[];
    error?: string;
  };
  if (!response.ok || !Array.isArray(body.modules)) {
    throw new Error(body.error ?? 'Unable to load server bot modules.');
  }
  return {
    guildId: body.guildId ?? guildId,
    modules: body.modules,
  };
}

export async function updateAdminServerStatus(
  guildId: string,
  input: { suspended: boolean; reason?: string }
): Promise<{ message: string }> {
  const response = await fetch(`/api/admin/servers/${encodeURIComponent(guildId)}/status`, {
    method: 'PATCH',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  const body = (await response.json().catch(() => ({}))) as {
    message?: string;
    error?: string;
  };
  if (!response.ok) {
    throw new Error(body.error ?? 'Unable to update server status.');
  }
  return {
    message:
      body.message ??
      (input.suspended ? 'Server has been suspended.' : 'Server has been re-opened.'),
  };
}

export async function updateAdminServerBot(
  guildId: string,
  botId: string,
  enabled: boolean
): Promise<{ module: ServerBotModuleState; message: string }> {
  const response = await fetch(
    `/api/admin/servers/${encodeURIComponent(guildId)}/bots/${encodeURIComponent(botId)}`,
    {
      method: 'PATCH',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled }),
    }
  );
  const body = (await response.json().catch(() => ({}))) as {
    module?: ServerBotModuleState;
    message?: string;
    error?: string;
  };
  if (!response.ok || !body.module) {
    throw new Error(body.error ?? 'Unable to toggle server bot.');
  }
  return {
    module: body.module,
    message: body.message ?? 'Bot module status updated.',
  };
}

export async function bulkUpdateAdminServerBots(
  guildId: string,
  enabled: boolean
): Promise<{ modules: ServerBotModuleState[]; message: string }> {
  const response = await fetch(`/api/admin/servers/${encodeURIComponent(guildId)}/bots/bulk`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ enabled }),
  });
  const body = (await response.json().catch(() => ({}))) as {
    modules?: ServerBotModuleState[];
    message?: string;
    error?: string;
  };
  if (!response.ok || !Array.isArray(body.modules)) {
    throw new Error(body.error ?? 'Unable to update server bots.');
  }
  return {
    modules: body.modules,
    message: body.message ?? 'All server bots updated.',
  };
}

export async function leaveAdminServer(guildId: string): Promise<{ message: string }> {
  const response = await fetch(`/api/admin/servers/${encodeURIComponent(guildId)}/leave`, {
    method: 'POST',
    credentials: 'include',
  });
  const body = (await response.json().catch(() => ({}))) as {
    message?: string;
    error?: string;
  };
  if (!response.ok) {
    throw new Error(body.error ?? 'Unable to remove bot from server.');
  }
  return {
    message: body.message ?? 'Bot removed from server.',
  };
}

export async function fetchAdminSystem(): Promise<AdminSystemDiagnosticsResponse> {
  const response = await fetch('/api/admin/system', { credentials: 'include' });
  const body = (await response.json().catch(() => ({}))) as Partial<AdminSystemDiagnosticsResponse> & {
    error?: string;
  };
  if (!response.ok || !body.aiStatus) {
    throw new Error(body.error ?? 'Unable to load system diagnostics.');
  }
  return body as AdminSystemDiagnosticsResponse;
}

export async function fetchAdminLogs(
  severity: AdminEventSeverity | 'all' = 'all'
): Promise<AdminLogsResponse> {
  const response = await fetch(
    `/api/admin/logs?severity=${encodeURIComponent(severity)}`,
    { credentials: 'include' }
  );
  const body = (await response.json().catch(() => ({}))) as Partial<AdminLogsResponse> & {
    error?: string;
  };
  if (!response.ok || !Array.isArray(body.auditEvents)) {
    throw new Error(body.error ?? 'Unable to load audit logs.');
  }
  return body as AdminLogsResponse;
}

export interface DashboardMediaCatalog {
  reciters: Array<{ key: string; name: string; arabicName: string; basePath: string }>;
  quranRadios: Array<{ key: string; title: string; reciter: string; url: string }>;
  musicRadios: Array<{
    key: string;
    title: string;
    artist: string;
    url: string;
    source: string;
    isLiveStream?: boolean;
  }>;
  surahs: Array<{ number: number; name: string; arabicName: string; ayahs: number }>;
}

export interface DashboardMusicSearchItem {
  title: string;
  artist: string;
  url: string;
  source: string;
  durationSeconds?: number;
  isLiveStream?: boolean;
}

export async function fetchDashboardMediaCatalog(): Promise<DashboardMediaCatalog> {
  const response = await fetch('/api/dashboard/music/catalog', { credentials: 'include' });
  const body = (await response.json().catch(() => ({}))) as Partial<DashboardMediaCatalog> & {
    error?: string;
  };
  if (!response.ok || !Array.isArray(body.reciters)) {
    throw new Error(body.error ?? 'Unable to load Music & Qur’an catalog.');
  }
  return body as DashboardMediaCatalog;
}

export async function searchDashboardMusic(query: string): Promise<DashboardMusicSearchItem[]> {
  const response = await fetch(
    `/api/dashboard/music/search?q=${encodeURIComponent(query)}`,
    { credentials: 'include' }
  );
  const body = (await response.json().catch(() => ({}))) as {
    results?: DashboardMusicSearchItem[];
    error?: string;
  };
  if (!response.ok || !Array.isArray(body.results)) {
    throw new Error(body.error ?? 'Unable to search music right now.');
  }
  return body.results;
}

export async function saveGuildMediaSettings(
  guildId: string,
  payload: {
    music: {
      enabled: boolean;
      defaultVolume: number;
      defaultLoopMode: 'off' | 'track' | 'queue';
      defaultRadioStation: 'lofi' | 'chill' | 'pop' | 'jazz' | 'quran' | 'somali';
    };
    quran: {
      enabled: boolean;
      defaultReciter: string;
      defaultRadioStation: string;
      defaultVolume: number;
      autoNextSurah: boolean;
    };
  }
): Promise<void> {
  const response = await fetch(
    `/api/dashboard/servers/${encodeURIComponent(guildId)}/media-settings`,
    {
      method: 'PUT',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  const body = (await response.json().catch(() => ({}))) as { error?: string };
  if (!response.ok) {
    throw new Error(body.error ?? 'Unable to save Music & Qur’an settings.');
  }
}

export async function fetchGuildTicketsOverview(
  guildId: string
): Promise<GuildTicketsOverviewResponse> {
  const response = await fetch(`/api/dashboard/servers/${encodeURIComponent(guildId)}/tickets`, {
    credentials: 'include',
  });
  const body = (await response.json().catch(() => ({}))) as Partial<GuildTicketsOverviewResponse> & {
    error?: string;
  };
  if (!response.ok || !body.settings || !Array.isArray(body.tickets)) {
    throw new Error(body.error ?? 'Unable to load CARDOSO TICKETS Studio.');
  }
  return body as GuildTicketsOverviewResponse;
}

export async function saveGuildTicketSettings(
  guildId: string,
  input: TicketSettingsInput
): Promise<{ settings: TicketSettingsInput; message: string }> {
  const response = await fetch(
    `/api/dashboard/servers/${encodeURIComponent(guildId)}/ticket-settings`,
    {
      method: 'PUT',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    }
  );
  const body = (await response.json().catch(() => ({}))) as {
    settings?: TicketSettingsInput;
    message?: string;
    error?: string;
    details?: Record<string, string[]>;
  };
  if (!response.ok || !body.settings) {
    throw new Error(extractApiError(body, 'Unable to save ticket system settings.'));
  }
  return {
    settings: body.settings,
    message: body.message ?? 'Ticket system settings saved.',
  };
}

export async function updateGuildTicketAction(
  guildId: string,
  ticketId: string,
  input: {
    action: 'close' | 'reopen' | 'priority' | 'pending' | 'unclaim' | 'transfer' | 'note';
    reason?: string;
    priority?: TicketPriority;
    department?: string;
    noteText?: string;
  }
): Promise<{ ticket: TicketRecordSummary; message: string }> {
  const response = await fetch(
    `/api/dashboard/servers/${encodeURIComponent(guildId)}/tickets/${encodeURIComponent(ticketId)}`,
    {
      method: 'PATCH',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    }
  );
  const body = (await response.json().catch(() => ({}))) as {
    ticket?: TicketRecordSummary;
    message?: string;
    error?: string;
  };
  if (!response.ok || !body.ticket) {
    throw new Error(body.error ?? 'Unable to update ticket.');
  }
  return {
    ticket: body.ticket,
    message: body.message ?? 'Ticket updated.',
  };
}
