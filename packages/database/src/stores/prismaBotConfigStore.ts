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

  constructor(prisma: PrismaClient) {
    this.prisma = prisma;
  }

  async getServerPresence(guildId: string): Promise<ServerPresenceRecord | null> {
    const server = await this.prisma.server.findUnique({ where: { guildId } });
    if (!server) return null;
    return {
      guildId: server.guildId,
      name: server.name,
      botPresent: server.botPresent,
      memberCount: server.memberCount,
      joinedAt: server.joinedAt ? server.joinedAt.toISOString() : null,
      updatedAt: server.updatedAt.toISOString(),
    };
  }

  async listAllServerPresences(): Promise<ServerPresenceRecord[]> {
    const servers = await this.prisma.server.findMany({
      orderBy: { updatedAt: 'desc' },
    });
    return servers.map((server) => ({
      guildId: server.guildId,
      name: server.name,
      botPresent: server.botPresent,
      memberCount: server.memberCount,
      joinedAt: server.joinedAt ? server.joinedAt.toISOString() : null,
      updatedAt: server.updatedAt.toISOString(),
    }));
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
    botPresent: boolean;
    memberCount?: number | null;
  }): Promise<ServerPresenceRecord> {
    const server = await this.prisma.server.upsert({
      where: { guildId: input.guildId },
      create: {
        guildId: input.guildId,
        name: input.name,
        botPresent: input.botPresent,
        memberCount: input.memberCount ?? null,
        joinedAt: input.botPresent ? new Date() : null,
      },
      update: {
        name: input.name,
        botPresent: input.botPresent,
        ...(input.memberCount !== undefined ? { memberCount: input.memberCount } : {}),
        ...(input.botPresent ? { joinedAt: new Date() } : {}),
      },
    });

    return {
      guildId: server.guildId,
      name: server.name,
      botPresent: server.botPresent,
      memberCount: server.memberCount,
      joinedAt: server.joinedAt ? server.joinedAt.toISOString() : null,
      updatedAt: server.updatedAt.toISOString(),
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
