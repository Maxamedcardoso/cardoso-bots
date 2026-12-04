import {
  CARDOSO_BOTS,
  type BotConfigValues,
  type BotDefinition,
  type ServerBotModuleState,
  type StorageEngineKind,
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
      if (str.length > 200) {
        throw new Error(`Configuration option "${key}" cannot exceed 200 characters.`);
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

  // Least-privilege baseline for Phase 3–5 modular bot commands: 1099511627776 (Moderate Members) + core text/embed/role/voice bits
  const permissions = '1102124903488';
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
