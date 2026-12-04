import type { Prisma, PrismaClient } from '@prisma/client';
import {
  CARDOSO_BOTS,
  type AdminSupportInquiryItem,
  type BotConfigValues,
  type ServerBotModuleState,
  type StorageEngineKind,
  type SupportInquiryInput,
  type SupportInquiryReceipt,
} from '@cardoso/shared';
import crypto from 'node:crypto';
import {
  findCatalogBot,
  getDefaultBotConfig,
  validateAndMergeBotConfig,
  type BotConfigStore,
  type ServerPresenceRecord,
} from './types.js';

/**
 * Production PostgreSQL + Prisma ORM implementation of BotConfigStore.
 */
export class PrismaBotConfigStore implements BotConfigStore {
  public readonly engine: StorageEngineKind = 'postgresql-prisma';
  private readonly prisma: PrismaClient;
  private schemaReadyPromise: Promise<void> | null = null;

  constructor(prisma: PrismaClient) {
    this.prisma = prisma;
  }

  /**
   * Ensures additive Server control columns exist on existing PostgreSQL databases
   * (zero-downtime compatibility across Render Web/API and KataBump Bot deploys).
   */
  private ensureServerControlColumns(): Promise<void> {
    if (!this.schemaReadyPromise) {
      this.schemaReadyPromise = (async () => {
        const statements = [
          'ALTER TABLE "Server" ADD COLUMN IF NOT EXISTS "ownerDiscordId" TEXT',
          'ALTER TABLE "Server" ADD COLUMN IF NOT EXISTS "ownerUsername" TEXT',
          'ALTER TABLE "Server" ADD COLUMN IF NOT EXISTS "suspended" BOOLEAN NOT NULL DEFAULT false',
          'ALTER TABLE "Server" ADD COLUMN IF NOT EXISTS "suspendedReason" TEXT',
          'ALTER TABLE "Server" ADD COLUMN IF NOT EXISTS "suspendedAt" TIMESTAMP(3)',
          'ALTER TABLE "Server" ADD COLUMN IF NOT EXISTS "suspendedBy" TEXT',
        ];
        for (const sql of statements) {
          await this.prisma.$executeRawUnsafe(sql);
        }
      })().catch(() => {
        // Allow retry if DB had a transient hiccup on first call
        this.schemaReadyPromise = null;
      });
    }
    return this.schemaReadyPromise;
  }

  private toPresenceRecord(server: {
    guildId: string;
    name: string;
    iconUrl: string | null;
    ownerDiscordId: string | null;
    ownerUsername: string | null;
    botPresent: boolean;
    suspended: boolean;
    suspendedReason: string | null;
    suspendedAt: Date | null;
    suspendedBy: string | null;
    memberCount: number | null;
    joinedAt: Date | null;
    updatedAt: Date;
  }): ServerPresenceRecord {
    return {
      guildId: server.guildId,
      name: server.name,
      iconUrl: server.iconUrl,
      ownerDiscordId: server.ownerDiscordId,
      ownerUsername: server.ownerUsername,
      botPresent: server.botPresent,
      suspended: server.suspended,
      suspendedReason: server.suspendedReason,
      suspendedAt: server.suspendedAt ? server.suspendedAt.toISOString() : null,
      suspendedBy: server.suspendedBy,
      memberCount: server.memberCount,
      joinedAt: server.joinedAt ? server.joinedAt.toISOString() : null,
      updatedAt: server.updatedAt.toISOString(),
    };
  }

  async getServerPresence(guildId: string): Promise<ServerPresenceRecord | null> {
    await this.ensureServerControlColumns();
    const server = await this.prisma.server.findUnique({ where: { guildId } });
    if (!server) return null;
    return this.toPresenceRecord(server);
  }

  async listAllServerPresences(): Promise<ServerPresenceRecord[]> {
    await this.ensureServerControlColumns();
    const servers = await this.prisma.server.findMany({
      orderBy: { updatedAt: 'desc' },
    });
    return servers.map((server) => this.toPresenceRecord(server));
  }

  async listAllEnabledModules(): Promise<
    Array<{ guildId: string; botId: string; updatedAt: string }>
  > {
    const installs = await this.prisma.botInstallation.findMany({
      where: { enabled: true },
      select: { guildId: true, botId: true, updatedAt: true },
    });
    return installs.map((i) => ({
      guildId: i.guildId,
      botId: i.botId,
      updatedAt: i.updatedAt.toISOString(),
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
    await this.ensureServerControlColumns();
    const existing = await this.prisma.server.findUnique({
      where: { guildId: input.guildId },
      select: { joinedAt: true },
    });
    const server = await this.prisma.server.upsert({
      where: { guildId: input.guildId },
      create: {
        guildId: input.guildId,
        name: input.name,
        iconUrl: input.iconUrl ?? null,
        ownerDiscordId: input.ownerDiscordId ?? null,
        ownerUsername: input.ownerUsername ?? null,
        botPresent: input.botPresent,
        memberCount: input.memberCount ?? null,
        joinedAt: input.botPresent ? new Date() : null,
      },
      update: {
        name: input.name,
        botPresent: input.botPresent,
        ...(input.iconUrl !== undefined ? { iconUrl: input.iconUrl } : {}),
        ...(input.ownerDiscordId !== undefined ? { ownerDiscordId: input.ownerDiscordId } : {}),
        ...(input.ownerUsername !== undefined ? { ownerUsername: input.ownerUsername } : {}),
        ...(input.memberCount !== undefined ? { memberCount: input.memberCount } : {}),
        ...(input.botPresent && !existing?.joinedAt ? { joinedAt: new Date() } : {}),
      },
    });

    return this.toPresenceRecord(server);
  }

  async setServerSuspended(input: {
    guildId: string;
    guildName?: string;
    suspended: boolean;
    reason?: string | null;
    actorUserId: string | null;
  }): Promise<ServerPresenceRecord> {
    await this.ensureServerControlColumns();
    const cleanReason = input.suspended
      ? (input.reason?.trim() || 'Suspended by platform administration.').slice(0, 240)
      : null;
    const now = new Date();

    const server = await this.prisma.server.upsert({
      where: { guildId: input.guildId },
      create: {
        guildId: input.guildId,
        name: input.guildName?.trim() || `Discord Server ${input.guildId}`,
        suspended: input.suspended,
        suspendedReason: cleanReason,
        suspendedAt: input.suspended ? now : null,
        suspendedBy: input.suspended ? input.actorUserId : null,
      },
      update: {
        ...(input.guildName?.trim() ? { name: input.guildName.trim() } : {}),
        suspended: input.suspended,
        suspendedReason: cleanReason,
        suspendedAt: input.suspended ? now : null,
        suspendedBy: input.suspended ? input.actorUserId : null,
      },
    });

    return this.toPresenceRecord(server);
  }

  async getServerSuspension(guildId: string): Promise<{ suspended: boolean; reason: string | null }> {
    await this.ensureServerControlColumns();
    const server = await this.prisma.server.findUnique({
      where: { guildId },
      select: { suspended: true, suspendedReason: true },
    });
    return {
      suspended: Boolean(server?.suspended),
      reason: server?.suspended ? server.suspendedReason ?? null : null,
    };
  }

  async listGuildModules(guildId: string): Promise<ServerBotModuleState[]> {
    const [installations, configs] = await Promise.all([
      this.prisma.botInstallation.findMany({ where: { guildId } }),
      this.prisma.botConfiguration.findMany({ where: { guildId } }),
    ]);

    const installMap = new Map(installations.map((i) => [i.botId, i]));
    const configMap = new Map(configs.map((c) => [c.botId, c]));

    return CARDOSO_BOTS.map((bot) => {
      const install = installMap.get(bot.id);
      const cfg = configMap.get(bot.id);
      const savedSettings =
        cfg && typeof cfg.settings === 'object' && cfg.settings !== null
          ? (cfg.settings as BotConfigValues)
          : undefined;

      return {
        bot,
        enabled: install?.enabled ?? false,
        config: {
          ...getDefaultBotConfig(bot),
          ...(savedSettings ?? {}),
        },
        updatedAt: (cfg?.updatedAt ?? install?.updatedAt)?.toISOString() ?? null,
        updatedByUserId: cfg?.updatedByUserId ?? install?.updatedByUserId ?? null,
      };
    });
  }

  async getGuildModule(guildId: string, botId: string): Promise<ServerBotModuleState | null> {
    const bot = findCatalogBot(botId);
    if (!bot) return null;

    const [install, cfg] = await Promise.all([
      this.prisma.botInstallation.findUnique({
        where: { guildId_botId: { guildId, botId: bot.id } },
      }),
      this.prisma.botConfiguration.findUnique({
        where: { guildId_botId: { guildId, botId: bot.id } },
      }),
    ]);

    const savedSettings =
      cfg && typeof cfg.settings === 'object' && cfg.settings !== null
        ? (cfg.settings as BotConfigValues)
        : undefined;

    return {
      bot,
      enabled: install?.enabled ?? false,
      config: {
        ...getDefaultBotConfig(bot),
        ...(savedSettings ?? {}),
      },
      updatedAt: (cfg?.updatedAt ?? install?.updatedAt)?.toISOString() ?? null,
      updatedByUserId: cfg?.updatedByUserId ?? install?.updatedByUserId ?? null,
    };
  }

  async isBotEnabled(guildId: string, botId: string): Promise<boolean> {
    const install = await this.prisma.botInstallation.findUnique({
      where: { guildId_botId: { guildId, botId } },
      select: { enabled: true },
    });
    return Boolean(install?.enabled);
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

    await this.prisma.server.upsert({
      where: { guildId: input.guildId },
      create: {
        guildId: input.guildId,
        name: input.guildName ?? `Discord Server ${input.guildId}`,
      },
      update: input.guildName ? { name: input.guildName } : {},
    });

    const existingConfig = await this.prisma.botConfiguration.findUnique({
      where: { guildId_botId: { guildId: input.guildId, botId: bot.id } },
    });

    const existingSettings =
      existingConfig && typeof existingConfig.settings === 'object' && existingConfig.settings !== null
        ? (existingConfig.settings as BotConfigValues)
        : undefined;

    const validatedConfig = validateAndMergeBotConfig(bot, existingSettings, input.config);

    const [install, cfg] = await this.prisma.$transaction([
      this.prisma.botInstallation.upsert({
        where: { guildId_botId: { guildId: input.guildId, botId: bot.id } },
        create: {
          guildId: input.guildId,
          botId: bot.id,
          enabled: input.enabled,
          updatedByUserId: input.updatedByUserId,
        },
        update: {
          enabled: input.enabled,
          updatedByUserId: input.updatedByUserId,
        },
      }),
      this.prisma.botConfiguration.upsert({
        where: { guildId_botId: { guildId: input.guildId, botId: bot.id } },
        create: {
          guildId: input.guildId,
          botId: bot.id,
          settings: validatedConfig as Prisma.InputJsonValue,
          updatedByUserId: input.updatedByUserId,
        },
        update: {
          settings: validatedConfig as Prisma.InputJsonValue,
          version: { increment: 1 },
          updatedByUserId: input.updatedByUserId,
        },
      }),
    ]);

    return {
      bot,
      enabled: install.enabled,
      config: validatedConfig,
      updatedAt: cfg.updatedAt.toISOString(),
      updatedByUserId: cfg.updatedByUserId,
    };
  }

  async saveSupportInquiry(inquiry: SupportInquiryInput): Promise<SupportInquiryReceipt> {
    const receivedAt = new Date();
    const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
    const referenceId = `CB-${receivedAt.toISOString().slice(0, 10).replace(/-/g, '')}-${suffix}`;

    await this.prisma.supportInquiry.create({
      data: {
        referenceId,
        name: inquiry.name,
        email: inquiry.email,
        topic: inquiry.topic,
        serverSize: inquiry.serverSize,
        message: inquiry.message,
        receivedAt,
      },
    });

    return {
      referenceId,
      receivedAt: receivedAt.toISOString(),
      topic: inquiry.topic,
      storageMode: 'postgresql-prisma',
      message: 'Your inquiry has been validated and persisted to PostgreSQL by the CARDOSO BOTS API.',
    };
  }

  async listSupportInquiries(limit = 50): Promise<AdminSupportInquiryItem[]> {
    const rows = await this.prisma.supportInquiry.findMany({
      orderBy: { receivedAt: 'desc' },
      take: Math.max(1, Math.min(200, limit)),
    });
    return rows.map((r) => ({
      referenceId: r.referenceId,
      name: r.name,
      email: r.email,
      topic: r.topic as AdminSupportInquiryItem['topic'],
      serverSize: r.serverSize as AdminSupportInquiryItem['serverSize'],
      message: r.message,
      receivedAt: r.receivedAt.toISOString(),
    }));
  }
}
