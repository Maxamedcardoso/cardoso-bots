import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import {
  CARDOSO_BOTS,
  type BotConfigValues,
  type ServerBotModuleState,
  type StorageEngineKind,
} from '@cardoso/shared';
import {
  findCatalogBot,
  getDefaultBotConfig,
  validateAndMergeBotConfig,
  type BotConfigStore,
  type ServerPresenceRecord,
  type StoredBotModuleConfig,
} from './types.js';

interface FileBotStoreData {
  servers: ServerPresenceRecord[];
  modules: StoredBotModuleConfig[];
}

const EMPTY_DATA: FileBotStoreData = {
  servers: [],
  modules: [],
};

/**
 * Atomic local JSON fallback implementation of BotConfigStore.
 * Used cleanly in offline tests or on 8GB RAM laptops when PostgreSQL is stopped.
 */
export class FileBotConfigStore implements BotConfigStore {
  public readonly engine: StorageEngineKind = 'local-file-fallback';
  private readonly filePath: string;
  private writeQueue: Promise<void> = Promise.resolve();

  constructor(dataDir: string) {
    this.filePath = path.join(dataDir, 'bot-config-store.json');
  }

  private async readData(): Promise<FileBotStoreData> {
    try {
      const raw = await fs.readFile(this.filePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<FileBotStoreData>;
      return {
        servers: Array.isArray(parsed.servers) ? parsed.servers : [],
        modules: Array.isArray(parsed.modules) ? parsed.modules : [],
      };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        return structuredClone(EMPTY_DATA);
      }
      throw error;
    }
  }

  private async mutate<T>(fn: (data: FileBotStoreData) => T | Promise<T>): Promise<T> {
    let result!: T;
    const operation = this.writeQueue.then(async () => {
      const data = await this.readData();
      result = await fn(data);

      await fs.mkdir(path.dirname(this.filePath), { recursive: true });
      const tempPath = `${this.filePath}.${crypto.randomBytes(6).toString('hex')}.tmp`;
      await fs.writeFile(tempPath, JSON.stringify(data, null, 2), 'utf8');
      await fs.rename(tempPath, this.filePath);
    });
    this.writeQueue = operation.catch(() => undefined);
    await operation;
    return result;
  }

  private normalizePresence(raw: Partial<ServerPresenceRecord> & { guildId: string; name: string }): ServerPresenceRecord {
    return {
      guildId: raw.guildId,
      name: raw.name,
      iconUrl: raw.iconUrl ?? null,
      ownerDiscordId: raw.ownerDiscordId ?? null,
      ownerUsername: raw.ownerUsername ?? null,
      botPresent: Boolean(raw.botPresent),
      suspended: Boolean(raw.suspended),
      suspendedReason: raw.suspendedReason ?? null,
      suspendedAt: raw.suspendedAt ?? null,
      suspendedBy: raw.suspendedBy ?? null,
      memberCount: raw.memberCount ?? null,
      joinedAt: raw.joinedAt ?? null,
      updatedAt: raw.updatedAt ?? new Date().toISOString(),
    };
  }

  async getServerPresence(guildId: string): Promise<ServerPresenceRecord | null> {
    const data = await this.readData();
    const found = data.servers.find((s) => s.guildId === guildId);
    return found ? this.normalizePresence(found) : null;
  }

  async listAllServerPresences(): Promise<ServerPresenceRecord[]> {
    const data = await this.readData();
    return data.servers
      .map((s) => this.normalizePresence(s))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async listAllEnabledModules(): Promise<
    Array<{ guildId: string; botId: string; updatedAt: string }>
  > {
    const data = await this.readData();
    return data.modules
      .filter((m) => m.enabled)
      .map((m) => ({
        guildId: m.guildId,
        botId: m.botId,
        updatedAt: m.updatedAt,
      }));
  }

  async upsertServerPresence(input: {
    guildId: string;
    name: string;
    iconUrl?: string | null;
    ownerDiscordId?: string | null;
    ownerUsername?: string | null;
    botPresent: boolean;
    memberCount?: number | null;
  }): Promise<ServerPresenceRecord> {
    return this.mutate((data) => {
      const now = new Date().toISOString();
      const rawExisting = data.servers.find((s) => s.guildId === input.guildId);
      const existing = rawExisting ? this.normalizePresence(rawExisting) : null;
      const next: ServerPresenceRecord = {
        guildId: input.guildId,
        name: input.name,
        iconUrl: input.iconUrl !== undefined ? input.iconUrl : existing?.iconUrl ?? null,
        ownerDiscordId:
          input.ownerDiscordId !== undefined
            ? input.ownerDiscordId
            : existing?.ownerDiscordId ?? null,
        ownerUsername:
          input.ownerUsername !== undefined
            ? input.ownerUsername
            : existing?.ownerUsername ?? null,
        botPresent: input.botPresent,
        suspended: existing?.suspended ?? false,
        suspendedReason: existing?.suspendedReason ?? null,
        suspendedAt: existing?.suspendedAt ?? null,
        suspendedBy: existing?.suspendedBy ?? null,
        memberCount: input.memberCount ?? existing?.memberCount ?? null,
        joinedAt: input.botPresent ? (existing?.joinedAt ?? now) : existing?.joinedAt ?? null,
        updatedAt: now,
      };
      data.servers = data.servers.filter((s) => s.guildId !== input.guildId);
      data.servers.push(next);
      return next;
    });
  }

  async setServerSuspended(input: {
    guildId: string;
    guildName?: string;
    suspended: boolean;
    reason?: string | null;
    actorUserId: string | null;
  }): Promise<ServerPresenceRecord> {
    return this.mutate((data) => {
      const now = new Date().toISOString();
      const rawExisting = data.servers.find((s) => s.guildId === input.guildId);
      const existing = rawExisting ? this.normalizePresence(rawExisting) : null;
      const cleanReason = input.suspended
        ? (input.reason?.trim() || 'Suspended by platform administration.').slice(0, 240)
        : null;

      const next: ServerPresenceRecord = {
        guildId: input.guildId,
        name: input.guildName?.trim() || existing?.name || `Discord Server ${input.guildId}`,
        iconUrl: existing?.iconUrl ?? null,
        ownerDiscordId: existing?.ownerDiscordId ?? null,
        ownerUsername: existing?.ownerUsername ?? null,
        botPresent: existing?.botPresent ?? false,
        suspended: input.suspended,
        suspendedReason: cleanReason,
        suspendedAt: input.suspended ? now : null,
        suspendedBy: input.suspended ? input.actorUserId : null,
        memberCount: existing?.memberCount ?? null,
        joinedAt: existing?.joinedAt ?? null,
        updatedAt: now,
      };
      data.servers = data.servers.filter((s) => s.guildId !== input.guildId);
      data.servers.push(next);
      return next;
    });
  }

  async getServerSuspension(guildId: string): Promise<{ suspended: boolean; reason: string | null }> {
    const presence = await this.getServerPresence(guildId);
    return {
      suspended: Boolean(presence?.suspended),
      reason: presence?.suspended ? presence.suspendedReason ?? null : null,
    };
  }

  async listGuildModules(guildId: string): Promise<ServerBotModuleState[]> {
    const data = await this.readData();
    const guildModules = new Map(
      data.modules.filter((m) => m.guildId === guildId).map((m) => [m.botId, m])
    );

    return CARDOSO_BOTS.map((bot) => {
      const stored = guildModules.get(bot.id);
      return {
        bot,
        enabled: stored?.enabled ?? false,
        config: stored
          ? { ...getDefaultBotConfig(bot), ...stored.config }
          : getDefaultBotConfig(bot),
        updatedAt: stored?.updatedAt ?? null,
        updatedByUserId: stored?.updatedByUserId ?? null,
      };
    });
  }

  async getGuildModule(guildId: string, botId: string): Promise<ServerBotModuleState | null> {
    const bot = findCatalogBot(botId);
    if (!bot) return null;

    const data = await this.readData();
    const stored = data.modules.find((m) => m.guildId === guildId && m.botId === bot.id);

    return {
      bot,
      enabled: stored?.enabled ?? false,
      config: stored
        ? { ...getDefaultBotConfig(bot), ...stored.config }
        : getDefaultBotConfig(bot),
      updatedAt: stored?.updatedAt ?? null,
      updatedByUserId: stored?.updatedByUserId ?? null,
    };
  }

  async isBotEnabled(guildId: string, botId: string): Promise<boolean> {
    const mod = await this.getGuildModule(guildId, botId);
    return Boolean(mod?.enabled);
  }

  async upsertGuildModule(input: {
    guildId: string;
    guildName?: string;
    botId: string;
    enabled: boolean;
    config?: BotConfigValues;
    updatedByUserId: string | null;
  }): Promise<ServerBotModuleState> {
    const bot = findCatalogBot(input.botId);
    if (!bot) {
      throw new Error(`Unknown bot module "${input.botId}".`);
    }

    return this.mutate((data) => {
      const now = new Date().toISOString();
      const existing = data.modules.find(
        (m) => m.guildId === input.guildId && m.botId === bot.id
      );

      const validatedConfig = validateAndMergeBotConfig(bot, existing?.config, input.config);

      const record: StoredBotModuleConfig = {
        guildId: input.guildId,
        botId: bot.id,
        enabled: input.enabled,
        config: validatedConfig,
        updatedAt: now,
        updatedByUserId: input.updatedByUserId,
      };

      data.modules = data.modules.filter(
        (m) => !(m.guildId === input.guildId && m.botId === bot.id)
      );
      data.modules.push(record);

      return {
        bot,
        enabled: record.enabled,
        config: record.config,
        updatedAt: record.updatedAt,
        updatedByUserId: record.updatedByUserId,
      };
    });
  }
}
