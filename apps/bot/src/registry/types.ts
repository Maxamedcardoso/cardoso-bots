import type { CentralAiEngine } from '@cardoso/ai';
import type {
  BotConfigStore,
  FileFeatureDataStore,
  StructuredLogger,
} from '@cardoso/database';
import type {
  BotDefinition,
  TicketPriority,
  TicketRecordSummary,
  TicketSettingsInput,
} from '@cardoso/shared';
import type {
  DiscordMusicPlayer,
  DiscordVoiceBridge,
  MusicQueueManager,
  MusicTrack,
  VoiceSessionManager,
} from '@cardoso/voice';
import type { RESTPostAPIChatInputApplicationCommandsJSONBody } from 'discord.js';

export interface DiscordRichEmbedField {
  name: string;
  value: string;
  inline?: boolean;
}

export interface DiscordRichEmbedSpec {
  color: number;
  author?: string;
  title: string;
  url?: string;
  thumbnailUrl?: string;
  description?: string;
  fields?: DiscordRichEmbedField[];
  footer?: string;
  timestamp?: boolean;
}

export interface CommandReplyPayload {
  content: string;
  embed?: DiscordRichEmbedSpec;
  ephemeral?: boolean;
  withVerifyButton?: boolean;
  withMusicControls?: boolean;
  musicSearchPickCount?: number;
}

export interface CommandUserOption {
  id: string;
  username: string;
}

/**
 * Clean, testable adapter over Discord.js ChatInputCommandInteraction.
 * Supports deferred replies for AI/translation calls and real moderation actions.
 */
export interface CommandInteractionLike {
  commandName: string;
  guildId: string | null;
  guildName: string | null;
  channelId: string | null;
  userId: string;
  username: string;
  hasManageGuildPermission: boolean;
  hasModerateMembersPermission: boolean;
  getSubcommand(): string | null;
  getStringOption(name: string): string | null;
  getBooleanOption(name: string): boolean | null;
  getIntegerOption(name: string): number | null;
  getUserOption(name: string): CommandUserOption | null;
  getChannelIdOption(name: string): string | null;
  getRoleIdOption(name: string): string | null;
  deferReply(ephemeral?: boolean): Promise<void>;
  reply(payload: CommandReplyPayload): Promise<void>;
  executeGuildModeration?: (input: {
    action: 'TIMEOUT' | 'KICK' | 'BAN';
    targetUserId: string;
    reason: string;
    durationMinutes?: number;
  }) => Promise<string>;
  joinCurrentVoiceChannel?: (
    bridge: DiscordVoiceBridge,
    overrideChannelId?: string | null,
    autoListen?: boolean
  ) => Promise<{ voiceChannelId: string; consentNotice: string }>;
  playMusicInCurrentVoiceChannel?: (
    player: DiscordMusicPlayer,
    track: MusicTrack
  ) => Promise<{ voiceChannelId: string }>;
  publishTicketPanel?: (input: {
    channelId: string;
    settings: TicketSettingsInput;
    titleOverride?: string | null;
    descriptionOverride?: string | null;
    departmentsOverride?: string | null;
    colorHexOverride?: string | null;
    style?: 'dropdown' | 'buttons';
  }) => Promise<{ channelId: string; messageId: string; departmentsCount: number }>;
  openTicketChannel?: (input: {
    department: string;
    subject: string;
    details?: string | null;
    reportedTarget?: string | null;
    reportReason?: string | null;
    evidenceUrl?: string | null;
    priority?: TicketPriority;
  }) => Promise<{ ticket: TicketRecordSummary; channelId: string | null; fallbackNote?: string }>;
  closeTicketChannel?: (input: {
    ticketId: string;
    reason?: string | null;
    rating?: number | null;
  }) => Promise<{ ticket: TicketRecordSummary; messageCount: number }>;
  reopenTicketChannel?: (ticketId: string) => Promise<TicketRecordSummary>;
  syncTicketEmbed?: (ticket: TicketRecordSummary, settings: TicketSettingsInput) => Promise<void>;
  checkTicketPermissions?: (
    settings: TicketSettingsInput
  ) => Promise<{ allPassed: boolean; checks: Array<{ label: string; ok: boolean; fixHint: string }> }>;
  manageTicketMember?: (input: {
    channelId: string;
    targetUserId: string;
    mode: 'add' | 'remove';
  }) => Promise<void>;
  sendTicketTranscript?: (ticket: TicketRecordSummary) => Promise<{ messageCount: number }>;
}

export interface GuildMessageEventLike {
  messageId?: string;
  guildId: string;
  channelId: string;
  authorId: string;
  authorUsername: string;
  authorDisplayName?: string;
  authorIsBot: boolean;
  content: string;
  botMentioned?: boolean;
  repliedToBot?: boolean;
  repliedToMessageId?: string | null;
  cleanContentWithoutBotMention?: string;
  deleteMessage?: () => Promise<void>;
  sendChannelNotice?: (text: string) => Promise<string | void>;
  replyToMessage?: (text: string) => Promise<string | void>;
  sendRichReply?: (payload: CommandReplyPayload) => Promise<void>;
  sendTyping?: () => Promise<void>;
  playMusicInCurrentVoiceChannel?: (
    player: DiscordMusicPlayer,
    track: MusicTrack
  ) => Promise<{ voiceChannelId: string }>;
  publishTicketPanel?: (input: {
    channelId: string;
    settings: TicketSettingsInput;
    titleOverride?: string | null;
    descriptionOverride?: string | null;
    departmentsOverride?: string | null;
    colorHexOverride?: string | null;
    style?: 'dropdown' | 'buttons';
  }) => Promise<{ channelId: string; messageId: string; departmentsCount: number }>;
  openTicketChannel?: (input: {
    department: string;
    subject: string;
    details?: string | null;
    reportedTarget?: string | null;
    reportReason?: string | null;
    evidenceUrl?: string | null;
    priority?: TicketPriority;
  }) => Promise<{ ticket: TicketRecordSummary; channelId: string | null; fallbackNote?: string }>;
  closeTicketChannel?: (input: {
    ticketId: string;
    reason?: string | null;
    rating?: number | null;
  }) => Promise<{ ticket: TicketRecordSummary; messageCount: number }>;
  reopenTicketChannel?: (ticketId: string) => Promise<TicketRecordSummary>;
  syncTicketEmbed?: (ticket: TicketRecordSummary, settings: TicketSettingsInput) => Promise<void>;
  checkTicketPermissions?: (
    settings: TicketSettingsInput
  ) => Promise<{ allPassed: boolean; checks: Array<{ label: string; ok: boolean; fixHint: string }> }>;
  manageTicketMember?: (input: {
    channelId: string;
    targetUserId: string;
    mode: 'add' | 'remove';
  }) => Promise<void>;
  sendTicketTranscript?: (ticket: TicketRecordSummary) => Promise<{ messageCount: number }>;
}

export interface BotModuleContext {
  store: BotConfigStore;
  featureStore: FileFeatureDataStore;
  aiEngine: CentralAiEngine;
  voiceManager: VoiceSessionManager;
  musicManager: MusicQueueManager;
  musicPlayer: DiscordMusicPlayer;
  voiceBridge: DiscordVoiceBridge;
  logger: StructuredLogger;
  registeredModulesCount: number;
}

export interface BotModulePlugin {
  readonly id: string;
  readonly definition: BotDefinition;
  readonly commandNames: readonly string[];
  readonly commandsJson: readonly RESTPostAPIChatInputApplicationCommandsJSONBody[];
  onLoad?(ctx: BotModuleContext): Promise<void>;
  onUnload?(ctx: BotModuleContext): Promise<void>;
  handleCommand?(interaction: CommandInteractionLike, ctx: BotModuleContext): Promise<void>;
  handleMessage?(event: GuildMessageEventLike, ctx: BotModuleContext): Promise<void>;
}
