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
