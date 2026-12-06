import {
  CARDOSO_BOTS,
  type BatuuloStoredProfile,
  type BotConfigValues,
  type BotDefinition,
  type ServerBotModuleState,
  type StorageEngineKind,
  type TicketFormType,
  type TicketPriority,
  type TicketRecordSummary,
  type TicketStaffNote,
  type TicketStatusKind,
  type TicketTranscriptMessage,
} from '@cardoso/shared';

export interface ServerPresenceRecord {
  guildId: string;
  name: string;
  iconUrl?: string | null;
  ownerDiscordId?: string | null;
  ownerUsername?: string | null;
  botPresent: boolean;
  suspended: boolean;
  suspendedReason: string | null;
  suspendedAt: string | null;
  suspendedBy: string | null;
  memberCount: number | null;
  joinedAt: string | null;
  updatedAt: string;
}

export interface StoredBotModuleConfig {
  guildId: string;
  botId: string;
  enabled: boolean;
  config: BotConfigValues;
  updatedAt: string;
  updatedByUserId: string | null;
}

export interface BotConfigStore {
  readonly engine: StorageEngineKind;

  getServerPresence(guildId: string): Promise<ServerPresenceRecord | null>;
  listAllServerPresences(): Promise<ServerPresenceRecord[]>;
  upsertServerPresence(input: {
    guildId: string;
    name: string;
    iconUrl?: string | null;
    ownerDiscordId?: string | null;
    ownerUsername?: string | null;
    botPresent: boolean;
    memberCount?: number | null;
  }): Promise<ServerPresenceRecord>;

  setServerSuspended(input: {
    guildId: string;
    guildName?: string;
    suspended: boolean;
    reason?: string | null;
    actorUserId: string | null;
  }): Promise<ServerPresenceRecord>;

  getServerSuspension(guildId: string): Promise<{ suspended: boolean; reason: string | null }>;

  listGuildModules(guildId: string): Promise<ServerBotModuleState[]>;
  listAllEnabledModules(): Promise<Array<{ guildId: string; botId: string; updatedAt: string }>>;
  getGuildModule(guildId: string, botId: string): Promise<ServerBotModuleState | null>;
  isBotEnabled(guildId: string, botId: string): Promise<boolean>;

  upsertGuildModule(input: {
    guildId: string;
    guildName?: string;
    botId: string;
    enabled: boolean;
    config?: BotConfigValues;
    updatedByUserId: string | null;
  }): Promise<ServerBotModuleState>;

  // Shared Support Tickets persistence (PostgreSQL in production so KataBump Bot <-> Render Web stay 100% synced)
  createSupportTicket(input: {
    guildId: string;
    guildName?: string;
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
  }): Promise<TicketRecordSummary>;

  setSupportTicketControlMessage(input: {
    guildId: string;
    ticketId: string;
    channelId?: string | null;
    controlMessageId: string;
  }): Promise<TicketRecordSummary | null>;

  getSupportTicket(guildId: string, ticketId: string): Promise<TicketRecordSummary | null>;
  getSupportTicketByChannel(guildId: string, channelId: string): Promise<TicketRecordSummary | null>;
  listSupportTickets(guildId: string, limit?: number): Promise<TicketRecordSummary[]>;
  listActiveSupportTicketsAllGuilds(): Promise<TicketRecordSummary[]>;
  listAllOpenSupportTicketCounts(): Promise<Map<string, number>>;
  countOpenSupportTicketsByUser(guildId: string, creatorDiscordId: string): Promise<number>;

  claimSupportTicket(input: {
    guildId: string;
    ticketId: string;
    staffDiscordId: string;
    staffUsername?: string | null;
  }): Promise<TicketRecordSummary | null>;

  unclaimSupportTicket(input: {
    guildId: string;
    ticketId: string;
    actorDiscordId: string;
    actorUsername?: string | null;
  }): Promise<TicketRecordSummary | null>;

  assignSupportTicket(input: {
    guildId: string;
    ticketId: string;
    staffDiscordId: string;
    staffUsername?: string | null;
    actorDiscordId: string;
    actorUsername?: string | null;
  }): Promise<TicketRecordSummary | null>;

  transferSupportTicket(input: {
    guildId: string;
    ticketId: string;
    department: string;
    departmentId?: string | null;
    actorDiscordId: string;
    actorUsername?: string | null;
  }): Promise<TicketRecordSummary | null>;

  setSupportTicketStatus(input: {
    guildId: string;
    ticketId: string;
    status: Exclude<TicketStatusKind, 'CLOSED'>;
    actorDiscordId: string;
    actorUsername?: string | null;
  }): Promise<TicketRecordSummary | null>;

  addSupportTicketNote(input: {
    guildId: string;
    ticketId: string;
    authorDiscordId: string;
    authorUsername: string;
    content: string;
  }): Promise<{ ticket: TicketRecordSummary; note: TicketStaffNote } | null>;

  touchSupportTicketActivity(input: {
    guildId: string;
    ticketId: string;
    isStaffResponder?: boolean;
  }): Promise<void>;

  markSupportTicketInactivityReminded(guildId: string, ticketId: string): Promise<void>;

  updateSupportTicketPriority(input: {
    guildId: string;
    ticketId: string;
    priority: TicketPriority;
    actorDiscordId?: string;
    actorUsername?: string | null;
  }): Promise<TicketRecordSummary | null>;

  reopenSupportTicket(
    guildId: string,
    ticketId: string,
    actorDiscordId?: string,
    actorUsername?: string | null
  ): Promise<TicketRecordSummary | null>;

  closeSupportTicket(input: {
    guildId: string;
    ticketId: string;
    reason?: string | null;
    rating?: number | null;
    feedbackComment?: string | null;
    transcript?: TicketTranscriptMessage[] | null;
    actorDiscordId?: string;
    actorUsername?: string | null;
  }): Promise<TicketRecordSummary | null>;

  rateSupportTicket(input: {
    guildId: string;
    ticketId: string;
    rating: number;
    comment?: string | null;
  }): Promise<TicketRecordSummary | null>;

  // Persistent Batuulo Somali Persona Memory (survives restarts across PostgreSQL & local fallback)
  getBatuuloProfile(guildId: string, userId: string): Promise<BatuuloStoredProfile | null>;

  listGuildBatuuloProfiles(guildId: string, limit?: number): Promise<BatuuloStoredProfile[]>;

  upsertBatuuloProfile(profile: BatuuloStoredProfile): Promise<BatuuloStoredProfile>;

  deleteBatuuloProfile(guildId: string, userId: string): Promise<void>;
}

export function getDefaultBotConfig(bot: BotDefinition): BotConfigValues {
  const defaults: BotConfigValues = {};
  for (const opt of bot.configOptions) {
    if (opt.type === 'boolean') {
      defaults[opt.key] = opt.defaultValue === 'true';
    } else if (opt.type === 'number') {
      const parsed = Number(opt.defaultValue);
      defaults[opt.key] = Number.isFinite(parsed) ? parsed : 0;
    } else {
      defaults[opt.key] = opt.defaultValue;
    }
  }
  return defaults;
}

export function validateAndMergeBotConfig(
  bot: BotDefinition,
  existing: BotConfigValues | undefined,
  patch: BotConfigValues | undefined
): BotConfigValues {
  const merged: BotConfigValues = {
    ...getDefaultBotConfig(bot),
    ...(existing ?? {}),
  };

  if (!patch) {
    return merged;
  }

  const allowedOptions = new Map(bot.configOptions.map((o) => [o.key, o]));

  for (const [key, rawValue] of Object.entries(patch)) {
    const spec = allowedOptions.get(key);
    if (!spec) {
      throw new Error(`Unknown configuration option "${key}" for ${bot.name}.`);
    }

    if (spec.type === 'boolean') {
      if (typeof rawValue !== 'boolean') {
        throw new Error(`Configuration option "${key}" must be a boolean.`);
      }
      merged[key] = rawValue;
    } else if (spec.type === 'number') {
      const num = typeof rawValue === 'number' ? rawValue : Number(rawValue);
      if (!Number.isFinite(num) || num < 0 || num > 100000) {
        throw new Error(`Configuration option "${key}" must be a valid number between 0 and 100000.`);
      }
      merged[key] = num;
    } else {
      const str = String(rawValue).trim();
      const maxLen = spec.maxLength ?? 400;
      if (str.length > maxLen) {
        throw new Error(`Configuration option "${key}" cannot exceed ${maxLen} characters.`);
      }
      merged[key] = str;
    }
  }

  return merged;
}

export function findCatalogBot(botId: string): BotDefinition | undefined {
  return CARDOSO_BOTS.find((b) => b.id === botId || b.slug === botId);
}

/**
 * Generates an official Discord Bot OAuth2 Invite URL scoped strictly to the target guild
 * with standard modular bot permissions (Send Messages, Embed Links, Manage Roles, Moderate Members,
 * Manage Messages, Read Message History, Connect, Speak).
 */
export function buildDiscordBotInviteUrl(clientId: string, guildId?: string): string | null {
  const trimmedClientId = clientId.trim();
  if (!trimmedClientId) return null;

  // Least-privilege baseline for modular bot commands including Manage Channels, Manage Threads, and Attach Files for CARDOSO TICKETS
  const permissions = '1119304805456';
  const params = new URLSearchParams({
    client_id: trimmedClientId,
    permissions,
    scope: 'bot applications.commands',
  });

  if (guildId) {
    params.set('guild_id', guildId);
    params.set('disable_guild_select', 'true');
  }

  return `https://discord.com/oauth2/authorize?${params.toString()}`;
}
