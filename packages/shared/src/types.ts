export type BotCategory =
  | 'ai-voice'
  | 'moderation-safety'
  | 'community-support'
  | 'engagement'
  | 'utility-analytics';

export type BotIconName =
  | 'Sparkles'
  | 'Mic'
  | 'ShieldAlert'
  | 'Ticket'
  | 'UserCheck'
  | 'Languages'
  | 'Trophy'
  | 'Music'
  | 'BookOpen'
  | 'Workflow'
  | 'BarChart3';

export type ResourceProfile = 'light' | 'medium' | 'heavy-optional';

export interface BotCommandSpec {
  name: string;
  usage: string;
  description: string;
  accessLevel: 'Everyone' | 'Moderator' | 'Administrator';
}

export interface BotConfigOption {
  key: string;
  label: string;
  type: 'boolean' | 'select' | 'string' | 'number';
  defaultValue: string;
  description: string;
  maxLength?: number;
}

export interface BotDefinition {
  id: string;
  slug: string;
  name: string;
  shortTagline: string;
  category: BotCategory;
  categoryLabel: string;
  icon: BotIconName;
  accentFrom: string;
  accentTo: string;
  releasePhase: number;
  status: 'catalog-documented' | 'active';
  summary: string;
  longDescription: string;
  languages: string[];
  capabilities: string[];
  commands: BotCommandSpec[];
  requiredPermissions: string[];
  configOptions: BotConfigOption[];
  privacyGuarantees: string[];
  freeFirstNotes: string;
  resourceProfile: ResourceProfile;
  ramRecommendation: string;
}

export interface DevelopmentPhase {
  phase: number;
  title: string;
  somaliTitle: string;
  status: 'completed' | 'next' | 'planned';
  summary: string;
  deliverables: string[];
}

export interface FreeFirstTierItem {
  layer: string;
  freeOption: string;
  limitsAndNotes: string;
  optionalPaidPath: string;
}

export interface PlatformStatusResponse {
  brand: string;
  tagline: string;
  version: string;
  currentPhase: number;
  environment: string;
  apiStatus: 'online';
  totalBotsCataloged: number;
  phases: DevelopmentPhase[];
  freeFirstMatrix: FreeFirstTierItem[];
  timestamp: string;
}

export interface SupportInquiryInput {
  name: string;
  email: string;
  topic: 'general' | 'bot-setup' | 'self-hosting' | 'security' | 'partnership';
  serverSize: 'under-100' | '100-1000' | '1000-10000' | '10000-plus' | 'not-applicable';
  message: string;
}

export interface SupportInquiryReceipt {
  referenceId: string;
  receivedAt: string;
  topic: SupportInquiryInput['topic'];
  storageMode: string;
  message: string;
}

export type UserRole = 'USER' | 'ADMIN';

export type GuildAccessRole = 'OWNER' | 'ADMINISTRATOR' | 'MANAGER';

export interface LinkedDiscordAccount {
  discordId: string;
  username: string;
  globalName: string | null;
  avatarUrl: string | null;
  connectedAt: string;
  lastSyncedAt: string | null;
}

export interface AuthUser {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
  discordAccount: LinkedDiscordAccount | null;
  createdAt: string;
  lastLoginAt: string | null;
}

export interface ConnectedGuild {
  guildId: string;
  name: string;
  iconUrl: string | null;
  owner: boolean;
  permissionsBitfield: string;
  hasAdministrator: boolean;
  hasManageGuild: boolean;
  accessRole: GuildAccessRole;
  syncedAt: string;
}

export interface AuthSessionResponse {
  authenticated: boolean;
  user: AuthUser | null;
  discordOAuthConfigured: boolean;
  discordRedirectUri: string;
  sessionExpiresAt: string | null;
}

export interface ActiveSessionInfo {
  id: string;
  createdAt: string;
  expiresAt: string;
  userAgent: string;
  current: boolean;
}

export interface ConnectedServersResponse {
  discordConnected: boolean;
  guilds: ConnectedGuild[];
  syncedAt: string | null;
}

export type StorageEngineKind = 'postgresql-prisma' | 'local-file-fallback';

export type BotConfigValues = Record<string, string | number | boolean>;

export interface ServerBotModuleState {
  bot: BotDefinition;
  enabled: boolean;
  config: BotConfigValues;
  updatedAt: string | null;
  updatedByUserId: string | null;
}

export interface GuildBotConfigsResponse {
  guildId: string;
  guildName: string;
  botPresent: boolean;
  suspended?: boolean;
  suspendedReason?: string | null;
  inviteUrl: string | null;
  storageEngine: StorageEngineKind;
  modules: ServerBotModuleState[];
}

export interface UpdateBotConfigInput {
  enabled: boolean;
  config: BotConfigValues;
}

export interface BackgroundJobStatus {
  name: string;
  description: string;
  intervalMs: number;
  running: boolean;
  runCount: number;
  lastRunAt: string | null;
  lastDurationMs: number | null;
  lastStatus: 'idle' | 'ok' | 'error';
  lastError: string | null;
}

export interface PlatformEngineStatusResponse {
  phase: number;
  storageEngine: StorageEngineKind;
  databaseUrlConfigured: boolean;
  discordBotTokenConfigured: boolean;
  discordClientIdConfigured: boolean;
  registeredModulesCount: number;
  jobs: BackgroundJobStatus[];
  timestamp: string;
}

export type AiLanguageCode = 'so' | 'en' | 'ar' | 'other';

export type AiPersonalityId = 'helpful-global' | 'formal' | 'community' | 'coder';

export interface AiProviderHealthItem {
  name: string;
  kind: 'gemini-free' | 'openai-compatible-free' | 'ollama-local';
  model: string;
  configured: boolean;
  reachable: boolean;
  note: string;
}

export interface AiEngineStatusResponse {
  neverSilentPaidSwitch: true;
  freeFirstNotice: string;
  providers: AiProviderHealthItem[];
  timestamp: string;
}

export interface AiChatTestResponse {
  reply: string;
  providerName: string;
  providerKind: 'gemini-free' | 'openai-compatible-free' | 'ollama-local';
  model: string;
  detectedLanguage: AiLanguageCode;
  usedFallback: boolean;
  latencyMs: number;
}

export interface ModerationLogEntry {
  id: string;
  guildId: string;
  action: 'WARN' | 'TIMEOUT' | 'KICK' | 'BAN' | 'ANTI_SPAM' | 'ANTI_RAID' | 'ANTI_PHISHING';
  targetDiscordId: string;
  actorDiscordId: string;
  reason: string;
  createdAt: string;
}

export type TicketPriority = 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT';
export type TicketStatusKind = 'OPEN' | 'CLAIMED' | 'PENDING' | 'CLOSED';
export type TicketLanguage = 'en' | 'so' | 'ar';
export type TicketFormType = 'general' | 'report-player' | 'report-leader' | 'report-admin';

export interface TicketTranscriptMessage {
  authorId: string;
  authorTag: string;
  isBot?: boolean;
  content: string;
  attachments?: string[];
  createdAt: string;
}

export interface TicketStaffNote {
  id: string;
  authorDiscordId: string;
  authorUsername: string;
  content: string;
  createdAt: string;
}

export interface TicketActivityEntry {
  action: string;
  actorDiscordId: string;
  actorUsername?: string | null;
  detail: string;
  createdAt: string;
}

export interface TicketDepartmentConfig {
  id: string;
  name: string;
  emoji: string;
  description: string;
  formType: TicketFormType;
  categoryId?: string;
  staffRoleId?: string;
  channelPrefix?: string;
  restrictedToHighStaff?: boolean;
}

export interface TicketPanelConfig {
  id: string;
  name: string;
  title: string;
  description: string;
  colorHex: string;
  style: 'dropdown' | 'buttons';
  departmentIds: string[];
  channelId?: string;
  messageId?: string;
  updatedAt?: string;
}

export interface TicketFaqItem {
  id: string;
  trigger: string;
  question: string;
  answer: string;
}

export interface TicketRecordSummary {
  id: string;
  ticketNumber?: number;
  guildId: string;
  channelId?: string | null;
  controlMessageId?: string | null;
  department: string;
  departmentId?: string | null;
  formType?: TicketFormType;
  subject: string;
  details?: string | null;
  reportedTarget?: string | null;
  reportReason?: string | null;
  evidenceUrl?: string | null;
  priority?: TicketPriority;
  creatorDiscordId: string;
  creatorUsername?: string | null;
  assigneeDiscordId: string | null;
  assigneeUsername?: string | null;
  status: TicketStatusKind;
  feedbackRating: number | null;
  feedbackComment?: string | null;
  closeReason?: string | null;
  staffNotes?: TicketStaffNote[];
  activityLog?: TicketActivityEntry[];
  transcript?: TicketTranscriptMessage[] | null;
  firstResponseAt?: string | null;
  lastActivityAt?: string | null;
  inactivityRemindedAt?: string | null;
  createdAt: string;
  updatedAt?: string | null;
  closedAt: string | null;
}

export interface TicketSettingsInput {
  enabled: boolean;
  language: TicketLanguage;
  departments: string;
  customDepartments?: TicketDepartmentConfig[];
  panels?: TicketPanelConfig[];
  faqs?: TicketFaqItem[];
  categoryId: string;
  staffRoleId: string;
  highStaffRoleId?: string;
  logChannelId: string;
  maxOpenPerUser: number;
  channelNamingPattern?: string;
  panelTitle: string;
  panelDescription: string;
  panelColorHex?: string;
  welcomeMessage: string;
  collectFeedback: boolean;
  inactivityReminderHours?: number;
  autoCloseHours?: number;
  aiAssistEnabled?: boolean;
  aiAssistConsentAccepted?: boolean;
}

export interface TicketAnalyticsSummary {
  total: number;
  open: number;
  claimed: number;
  pending: number;
  closed: number;
  averageRating: number | null;
  ratingsCount: number;
  avgFirstResponseMinutes: number | null;
  avgResolutionMinutes: number | null;
  byDepartment: Array<{ department: string; total: number; open: number }>;
  staffLeaderboard: Array<{
    staffDiscordId: string;
    staffUsername: string;
    handledCount: number;
    activeCount: number;
  }>;
}

export interface GuildTicketsOverviewResponse {
  guildId: string;
  guildName: string;
  storageEngine: StorageEngineKind;
  settings: TicketSettingsInput;
  stats: TicketAnalyticsSummary;
  tickets: TicketRecordSummary[];
  timestamp: string;
}

export interface GamingProfileSummary {
  guildId: string;
  discordUserId: string;
  username: string;
  xp: number;
  level: number;
  messagesCount: number;
  achievements: string[];
  lastXpAt: string | null;
}

export interface ScheduledWorkflowSummary {
  id: string;
  guildId: string;
  channelId: string;
  intervalMinutes: number;
  message: string;
  enabled: boolean;
  createdBy: string;
  lastRunAt: string | null;
  runCount: number;
  createdAt: string;
}

export interface GuildActivityOverviewResponse {
  guildId: string;
  moderationLogs: ModerationLogEntry[];
  tickets: TicketRecordSummary[];
  leaderboard: GamingProfileSummary[];
  workflows: ScheduledWorkflowSummary[];
}

export interface VoiceBinaryDiagnostic {
  name: 'ffmpeg' | 'whisper.cpp' | 'piper-tts';
  configuredPath: string;
  available: boolean;
  installHint: string;
}

export interface VoiceSystemStatusResponse {
  phase: number;
  mode: 'single-speaker-mvp';
  zeroSecretRecording: true;
  storeRecordingsByDefault: false;
  musicCopyrightGuardActive: true;
  separateWorkerCommand: string;
  binaries: VoiceBinaryDiagnostic[];
  timestamp: string;
}

export interface CommandUsageRecord {
  id: string;
  guildId: string;
  botId: string;
  commandName: string;
  latencyMs: number;
  createdAt: string;
}

export interface DashboardServerSummary {
  guildId: string;
  name: string;
  iconUrl: string | null;
  accessRole: GuildAccessRole;
  botPresent: boolean;
  suspended?: boolean;
  suspendedReason?: string | null;
  inviteUrl: string | null;
  enabledBotsCount: number;
  commandsCount: number;
  moderationCount: number;
  openTicketsCount: number;
}

export interface CustomerDashboardOverviewResponse {
  user: AuthUser;
  discordConnected: boolean;
  storageEngine: StorageEngineKind;
  totals: {
    serversCount: number;
    enabledBotsTotal: number;
    commandsExecutedTotal: number;
    moderationActionsTotal: number;
    openTicketsTotal: number;
    activeWorkflowsTotal: number;
  };
  servers: DashboardServerSummary[];
  timestamp: string;
}

export interface GuildAnalyticsResponse {
  guildId: string;
  guildName: string;
  periodDays: number;
  privacyNotice: string;
  summary: {
    enabledBotsCount: number;
    totalCommands: number;
    totalModerationActions: number;
    totalTickets: number;
    openTickets: number;
    closedTickets: number;
    averageTicketRating: number | null;
    trackedMembers: number;
    activeWorkflows: number;
  };
  commandsByBot: Array<{ botId: string; count: number }>;
  moderationByAction: Array<{ action: ModerationLogEntry['action']; count: number }>;
  dailyCommands: Array<{ date: string; count: number }>;
  topMembers: GamingProfileSummary[];
  timestamp: string;
}

export interface GuildAiSettingsInput {
  enabled: boolean;
  personality: AiPersonalityId;
  memoryRetentionDays: number;
  fallbackToOllama: boolean;
}

export type AdminEventSeverity = 'info' | 'warn' | 'error' | 'security';

export interface AdminAuditEvent {
  id: string;
  severity: AdminEventSeverity;
  category: 'auth' | 'rbac' | 'bot' | 'system' | 'support';
  action: string;
  actorUserId: string | null;
  targetId: string | null;
  message: string;
  createdAt: string;
}

export interface AdminUserSummary {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
  discordConnected: boolean;
  discordUsername: string | null;
  connectedServersCount: number;
  activeSessionsCount: number;
  createdAt: string;
  lastLoginAt: string | null;
}

export interface AdminServerSummary {
  guildId: string;
  name: string;
  iconUrl?: string | null;
  ownerDiscordId?: string | null;
  ownerUsername?: string | null;
  joinedAt?: string | null;
  botPresent: boolean;
  suspended?: boolean;
  suspendedReason?: string | null;
  suspendedAt?: string | null;
  suspendedBy?: string | null;
  memberCount: number | null;
  enabledBotsCount: number;
  totalBotsCount?: number;
  enabledBotIds: string[];
  commands30d: number;
  moderationActions: number;
  openTickets: number;
  updatedAt: string | null;
}

export interface AdminSupportInquiryItem {
  referenceId: string;
  name: string;
  email: string;
  topic: SupportInquiryInput['topic'];
  serverSize: SupportInquiryInput['serverSize'];
  message: string;
  receivedAt: string;
}

export interface AdminOverviewResponse {
  phase: number;
  storageEngine: StorageEngineKind;
  totals: {
    usersCount: number;
    adminUsersCount: number;
    activeSessionsCount: number;
    serversCount: number;
    botPresentServersCount: number;
    suspendedServersCount?: number;
    enabledBotsTotal: number;
    commands30dTotal: number;
    moderationActionsTotal: number;
    openTicketsTotal: number;
    supportInquiriesCount: number;
    securityEventsCount: number;
  };
  botAdoption: Array<{
    botId: string;
    name: string;
    categoryLabel: string;
    enabledServersCount: number;
  }>;
  timestamp: string;
}

export interface AdminSystemDiagnosticsResponse {
  phase: number;
  storageEngine: StorageEngineKind;
  nodeVersion: string;
  platform: string;
  uptimeSeconds: number;
  memoryMb: {
    rss: number;
    heapUsed: number;
    heapTotal: number;
  };
  databaseUrlConfigured: boolean;
  discordBotTokenConfigured: boolean;
  discordOAuthConfigured: boolean;
  adminEmailsConfiguredCount: number;
  aiStatus: AiEngineStatusResponse;
  voiceStatus: VoiceSystemStatusResponse;
  jobs: BackgroundJobStatus[];
  timestamp: string;
}

export interface AdminLogsResponse {
  auditEvents: AdminAuditEvent[];
  supportInquiries: AdminSupportInquiryItem[];
  timestamp: string;
}

export type BatuuloGenderKind = 'male' | 'female' | 'unknown';

export type BatuuloStageKind =
  | 'first_contact'
  | 'awaiting_intro_answer'
  | 'declined_once'
  | 'declined_firmly'
  | 'acquainted';

export interface BatuuloStoredMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface BatuuloStoredProfile {
  guildId: string;
  userId: string;
  discordName: string;
  preferredName: string;
  gender: BatuuloGenderKind;
  stage: BatuuloStageKind;
  turnsCount: number;
  lastFlavorIndex: number;
  facts: string[];
  history: BatuuloStoredMessage[];
  updatedAt: string;
}
