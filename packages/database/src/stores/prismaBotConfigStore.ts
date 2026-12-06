import type { Prisma, PrismaClient } from '@prisma/client';
import {
  CARDOSO_BOTS,
  type AdminSupportInquiryItem,
  type BatuuloGenderKind,
  type BatuuloStageKind,
  type BatuuloStoredMessage,
  type BatuuloStoredProfile,
  type BotConfigValues,
  type ServerBotModuleState,
  type StorageEngineKind,
  type SupportInquiryInput,
  type SupportInquiryReceipt,
  type TicketActivityEntry,
  type TicketFormType,
  type TicketPriority,
  type TicketRecordSummary,
  type TicketStaffNote,
  type TicketStatusKind,
  type TicketTranscriptMessage,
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
          'ALTER TABLE "SupportTicket" ADD COLUMN IF NOT EXISTS "ticketNumber" INTEGER NOT NULL DEFAULT 0',
          'ALTER TABLE "SupportTicket" ADD COLUMN IF NOT EXISTS "controlMessageId" TEXT',
          'ALTER TABLE "SupportTicket" ADD COLUMN IF NOT EXISTS "departmentId" TEXT',
          'ALTER TABLE "SupportTicket" ADD COLUMN IF NOT EXISTS "formType" TEXT NOT NULL DEFAULT \'general\'',
          'ALTER TABLE "SupportTicket" ADD COLUMN IF NOT EXISTS "subject" TEXT NOT NULL DEFAULT \'Support Request\'',
          'ALTER TABLE "SupportTicket" ADD COLUMN IF NOT EXISTS "details" TEXT',
          'ALTER TABLE "SupportTicket" ADD COLUMN IF NOT EXISTS "reportedTarget" TEXT',
          'ALTER TABLE "SupportTicket" ADD COLUMN IF NOT EXISTS "reportReason" TEXT',
          'ALTER TABLE "SupportTicket" ADD COLUMN IF NOT EXISTS "evidenceUrl" TEXT',
          'ALTER TABLE "SupportTicket" ADD COLUMN IF NOT EXISTS "priority" TEXT NOT NULL DEFAULT \'NORMAL\'',
          'ALTER TABLE "SupportTicket" ADD COLUMN IF NOT EXISTS "creatorUsername" TEXT',
          'ALTER TABLE "SupportTicket" ADD COLUMN IF NOT EXISTS "assigneeUsername" TEXT',
          'ALTER TABLE "SupportTicket" ADD COLUMN IF NOT EXISTS "closeReason" TEXT',
          'ALTER TABLE "SupportTicket" ADD COLUMN IF NOT EXISTS "staffNotes" JSONB',
          'ALTER TABLE "SupportTicket" ADD COLUMN IF NOT EXISTS "activityLog" JSONB',
          'ALTER TABLE "SupportTicket" ADD COLUMN IF NOT EXISTS "firstResponseAt" TIMESTAMP(3)',
          'ALTER TABLE "SupportTicket" ADD COLUMN IF NOT EXISTS "lastActivityAt" TIMESTAMP(3)',
          'ALTER TABLE "SupportTicket" ADD COLUMN IF NOT EXISTS "inactivityRemindedAt" TIMESTAMP(3)',
          'ALTER TABLE "SupportTicket" ADD COLUMN IF NOT EXISTS "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP',
          'CREATE INDEX IF NOT EXISTS "SupportTicket_guildId_channelId_idx" ON "SupportTicket"("guildId", "channelId")',
          'CREATE TABLE IF NOT EXISTS "BatuuloProfile" ("id" TEXT NOT NULL, "guildId" TEXT NOT NULL, "userId" TEXT NOT NULL, "discordName" TEXT NOT NULL, "preferredName" TEXT NOT NULL, "gender" TEXT NOT NULL DEFAULT \'unknown\', "stage" TEXT NOT NULL DEFAULT \'first_contact\', "turnsCount" INTEGER NOT NULL DEFAULT 0, "lastFlavorIndex" INTEGER NOT NULL DEFAULT -1, "facts" JSONB NOT NULL DEFAULT \'[]\'::jsonb, "history" JSONB NOT NULL DEFAULT \'[]\'::jsonb, "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "BatuuloProfile_pkey" PRIMARY KEY ("id"))',
          'CREATE UNIQUE INDEX IF NOT EXISTS "BatuuloProfile_guildId_userId_key" ON "BatuuloProfile"("guildId", "userId")',
          'CREATE INDEX IF NOT EXISTS "BatuuloProfile_guildId_updatedAt_idx" ON "BatuuloProfile"("guildId", "updatedAt")',
        ];
        // Add PENDING enum value idempotently for PostgreSQL databases created before PENDING existed
        await this.prisma
          .$executeRawUnsafe(
            'ALTER TYPE "TicketStatus" ADD VALUE IF NOT EXISTS \'PENDING\''
          )
          .catch(() => undefined);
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

  private normalizePriority(raw?: string | null): TicketPriority {
    const upper = (raw ?? 'NORMAL').toUpperCase();
    if (upper === 'LOW' || upper === 'HIGH' || upper === 'URGENT') return upper;
    return 'NORMAL';
  }

  private normalizeFormType(raw?: string | null): TicketFormType {
    if (raw === 'report-player' || raw === 'report-leader' || raw === 'report-admin') return raw;
    return 'general';
  }

  private nextActivityLog(
    current: unknown,
    entry: Omit<TicketActivityEntry, 'createdAt'>
  ): TicketActivityEntry[] {
    const existing = Array.isArray(current) ? ([...current] as TicketActivityEntry[]) : [];
    existing.push({
      ...entry,
      createdAt: new Date().toISOString(),
    });
    return existing.slice(-60);
  }

  private toTicketRecord(row: {
    id: string;
    ticketNumber: number;
    guildId: string;
    channelId: string;
    controlMessageId: string | null;
    creatorDiscordId: string;
    creatorUsername: string | null;
    assigneeDiscordId: string | null;
    assigneeUsername: string | null;
    department: string;
    departmentId: string | null;
    formType: string;
    subject: string;
    details: string | null;
    reportedTarget: string | null;
    reportReason: string | null;
    evidenceUrl: string | null;
    priority: string;
    status: string;
    feedbackRating: number | null;
    feedbackComment: string | null;
    closeReason: string | null;
    staffNotes: unknown;
    activityLog: unknown;
    transcript: unknown;
    firstResponseAt: Date | null;
    lastActivityAt: Date | null;
    inactivityRemindedAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
    closedAt: Date | null;
  }): TicketRecordSummary {
    const status: TicketStatusKind =
      row.status === 'CLAIMED'
        ? 'CLAIMED'
        : row.status === 'PENDING'
          ? 'PENDING'
          : row.status === 'CLOSED' || row.status === 'RESOLVED'
            ? 'CLOSED'
            : 'OPEN';
    const transcript = Array.isArray(row.transcript)
      ? (row.transcript as TicketTranscriptMessage[])
      : null;
    const staffNotes = Array.isArray(row.staffNotes)
      ? (row.staffNotes as TicketStaffNote[])
      : [];
    const activityLog = Array.isArray(row.activityLog)
      ? (row.activityLog as TicketActivityEntry[])
      : [];

    return {
      id: row.id,
      ticketNumber: row.ticketNumber || undefined,
      guildId: row.guildId,
      channelId: row.channelId || null,
      controlMessageId: row.controlMessageId ?? null,
      department: row.department,
      departmentId: row.departmentId ?? null,
      formType: this.normalizeFormType(row.formType),
      subject: row.subject || 'Support Request',
      details: row.details ?? null,
      reportedTarget: row.reportedTarget ?? null,
      reportReason: row.reportReason ?? null,
      evidenceUrl: row.evidenceUrl ?? null,
      priority: this.normalizePriority(row.priority),
      creatorDiscordId: row.creatorDiscordId,
      creatorUsername: row.creatorUsername ?? null,
      assigneeDiscordId: row.assigneeDiscordId ?? null,
      assigneeUsername: row.assigneeUsername ?? null,
      status,
      feedbackRating: row.feedbackRating ?? null,
      feedbackComment: row.feedbackComment ?? null,
      closeReason: row.closeReason ?? null,
      staffNotes,
      activityLog,
      transcript,
      firstResponseAt: row.firstResponseAt ? row.firstResponseAt.toISOString() : null,
      lastActivityAt: row.lastActivityAt ? row.lastActivityAt.toISOString() : row.updatedAt.toISOString(),
      inactivityRemindedAt: row.inactivityRemindedAt ? row.inactivityRemindedAt.toISOString() : null,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      closedAt: row.closedAt ? row.closedAt.toISOString() : null,
    };
  }

  async createSupportTicket(input: {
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
  }): Promise<TicketRecordSummary> {
    await this.ensureServerControlColumns();

    await this.prisma.server.upsert({
      where: { guildId: input.guildId },
      create: {
        guildId: input.guildId,
        name: input.guildName?.trim() || `Discord Server ${input.guildId}`,
      },
      update: input.guildName?.trim() ? { name: input.guildName.trim() } : {},
    });

    const agg = await this.prisma.supportTicket.aggregate({
      where: { guildId: input.guildId },
      _max: { ticketNumber: true },
      _count: { _all: true },
    });
    const nextNum = Math.max((agg._max.ticketNumber ?? 0) + 1, agg._count._all + 1);
    const paddedNum = String(nextNum).padStart(4, '0');
    const suffix = crypto.randomBytes(2).toString('hex').toUpperCase();
    const id = `TKT-${paddedNum}${suffix}`;
    const now = new Date();
    const deptName = input.department.trim().slice(0, 48) || 'Caawinaad';

    const created = await this.prisma.supportTicket.create({
      data: {
        id,
        ticketNumber: nextNum,
        guildId: input.guildId,
        channelId: input.channelId?.trim() || '',
        controlMessageId: input.controlMessageId?.trim() || null,
        creatorDiscordId: input.creatorDiscordId,
        creatorUsername: input.creatorUsername?.trim() || null,
        department: deptName,
        departmentId: input.departmentId?.trim() || null,
        formType: this.normalizeFormType(input.formType),
        subject: input.subject.trim().slice(0, 200) || 'Support Request',
        details: input.details?.trim().slice(0, 1500) || null,
        reportedTarget: input.reportedTarget?.trim().slice(0, 120) || null,
        reportReason: input.reportReason?.trim().slice(0, 200) || null,
        evidenceUrl: input.evidenceUrl?.trim().slice(0, 400) || null,
        priority: this.normalizePriority(input.priority),
        status: 'OPEN',
        staffNotes: [] as unknown as Prisma.InputJsonValue,
        activityLog: [
          {
            action: 'TICKET_CREATED',
            actorDiscordId: input.creatorDiscordId,
            actorUsername: input.creatorUsername?.trim() || null,
            detail: `Opened ticket #${paddedNum} in ${deptName}`,
            createdAt: now.toISOString(),
          },
        ] as unknown as Prisma.InputJsonValue,
        lastActivityAt: now,
      },
    });

    return this.toTicketRecord(created);
  }

  async setSupportTicketControlMessage(input: {
    guildId: string;
    ticketId: string;
    channelId?: string | null;
    controlMessageId: string;
  }): Promise<TicketRecordSummary | null> {
    await this.ensureServerControlColumns();
    const existing = await this.prisma.supportTicket.findFirst({
      where: { guildId: input.guildId, id: { equals: input.ticketId.trim(), mode: 'insensitive' } },
    });
    if (!existing) return null;
    const updated = await this.prisma.supportTicket.update({
      where: { id: existing.id },
      data: {
        ...(input.channelId !== undefined ? { channelId: input.channelId?.trim() || existing.channelId } : {}),
        controlMessageId: input.controlMessageId.trim(),
      },
    });
    return this.toTicketRecord(updated);
  }

  async getSupportTicket(guildId: string, ticketId: string): Promise<TicketRecordSummary | null> {
    await this.ensureServerControlColumns();
    const target = ticketId.trim();
    if (!target) return null;
    const row = await this.prisma.supportTicket.findFirst({
      where: {
        guildId,
        id: { equals: target, mode: 'insensitive' },
      },
    });
    return row ? this.toTicketRecord(row) : null;
  }

  async getSupportTicketByChannel(
    guildId: string,
    channelId: string
  ): Promise<TicketRecordSummary | null> {
    await this.ensureServerControlColumns();
    const cleanChannel = channelId.trim();
    if (!cleanChannel) return null;
    const row = await this.prisma.supportTicket.findFirst({
      where: { guildId, channelId: cleanChannel },
      orderBy: { createdAt: 'desc' },
    });
    return row ? this.toTicketRecord(row) : null;
  }

  async listSupportTickets(guildId: string, limit = 50): Promise<TicketRecordSummary[]> {
    await this.ensureServerControlColumns();
    const rows = await this.prisma.supportTicket.findMany({
      where: { guildId },
      orderBy: { createdAt: 'desc' },
      take: Math.max(1, Math.min(200, limit)),
    });
    return rows.map((r) => this.toTicketRecord(r));
  }

  async listActiveSupportTicketsAllGuilds(): Promise<TicketRecordSummary[]> {
    await this.ensureServerControlColumns();
    const rows = await this.prisma.supportTicket.findMany({
      where: {
        status: { in: ['OPEN', 'CLAIMED', 'PENDING'] },
      },
      orderBy: { createdAt: 'asc' },
      take: 500,
    });
    return rows.map((r) => this.toTicketRecord(r));
  }

  async listAllOpenSupportTicketCounts(): Promise<Map<string, number>> {
    await this.ensureServerControlColumns();
    const grouped = await this.prisma.supportTicket.groupBy({
      by: ['guildId'],
      where: {
        status: { in: ['OPEN', 'CLAIMED', 'PENDING'] },
      },
      _count: { _all: true },
    });
    const map = new Map<string, number>();
    for (const row of grouped) {
      map.set(row.guildId, row._count._all);
    }
    return map;
  }

  async countOpenSupportTicketsByUser(
    guildId: string,
    creatorDiscordId: string
  ): Promise<number> {
    await this.ensureServerControlColumns();
    return this.prisma.supportTicket.count({
      where: {
        guildId,
        creatorDiscordId,
        status: { in: ['OPEN', 'CLAIMED', 'PENDING'] },
      },
    });
  }

  async claimSupportTicket(input: {
    guildId: string;
    ticketId: string;
    staffDiscordId: string;
    staffUsername?: string | null;
  }): Promise<TicketRecordSummary | null> {
    await this.ensureServerControlColumns();
    const existing = await this.prisma.supportTicket.findFirst({
      where: {
        guildId: input.guildId,
        id: { equals: input.ticketId.trim(), mode: 'insensitive' },
      },
    });
    if (!existing || existing.status === 'CLOSED' || existing.status === 'RESOLVED') {
      return null;
    }
    const now = new Date();
    const updated = await this.prisma.supportTicket.update({
      where: { id: existing.id },
      data: {
        assigneeDiscordId: input.staffDiscordId,
        assigneeUsername: input.staffUsername?.trim() || existing.assigneeUsername,
        status: 'CLAIMED',
        firstResponseAt: existing.firstResponseAt ?? now,
        lastActivityAt: now,
        activityLog: this.nextActivityLog(existing.activityLog, {
          action: 'TICKET_CLAIMED',
          actorDiscordId: input.staffDiscordId,
          actorUsername: input.staffUsername?.trim() || null,
          detail: `Claimed by ${input.staffUsername?.trim() || input.staffDiscordId}`,
        }) as unknown as Prisma.InputJsonValue,
      },
    });
    return this.toTicketRecord(updated);
  }

  async unclaimSupportTicket(input: {
    guildId: string;
    ticketId: string;
    actorDiscordId: string;
    actorUsername?: string | null;
  }): Promise<TicketRecordSummary | null> {
    await this.ensureServerControlColumns();
    const existing = await this.prisma.supportTicket.findFirst({
      where: { guildId: input.guildId, id: { equals: input.ticketId.trim(), mode: 'insensitive' } },
    });
    if (!existing || existing.status === 'CLOSED' || existing.status === 'RESOLVED') {
      return null;
    }
    const updated = await this.prisma.supportTicket.update({
      where: { id: existing.id },
      data: {
        assigneeDiscordId: null,
        assigneeUsername: null,
        status: 'OPEN',
        lastActivityAt: new Date(),
        activityLog: this.nextActivityLog(existing.activityLog, {
          action: 'TICKET_UNCLAIMED',
          actorDiscordId: input.actorDiscordId,
          actorUsername: input.actorUsername?.trim() || null,
          detail: 'Returned ticket to unassigned OPEN queue',
        }) as unknown as Prisma.InputJsonValue,
      },
    });
    return this.toTicketRecord(updated);
  }

  async assignSupportTicket(input: {
    guildId: string;
    ticketId: string;
    staffDiscordId: string;
    staffUsername?: string | null;
    actorDiscordId: string;
    actorUsername?: string | null;
  }): Promise<TicketRecordSummary | null> {
    await this.ensureServerControlColumns();
    const existing = await this.prisma.supportTicket.findFirst({
      where: { guildId: input.guildId, id: { equals: input.ticketId.trim(), mode: 'insensitive' } },
    });
    if (!existing || existing.status === 'CLOSED' || existing.status === 'RESOLVED') {
      return null;
    }
    const now = new Date();
    const updated = await this.prisma.supportTicket.update({
      where: { id: existing.id },
      data: {
        assigneeDiscordId: input.staffDiscordId,
        assigneeUsername: input.staffUsername?.trim() || null,
        status: 'CLAIMED',
        firstResponseAt: existing.firstResponseAt ?? now,
        lastActivityAt: now,
        activityLog: this.nextActivityLog(existing.activityLog, {
          action: 'TICKET_ASSIGNED',
          actorDiscordId: input.actorDiscordId,
          actorUsername: input.actorUsername?.trim() || null,
          detail: `Assigned to ${input.staffUsername?.trim() || input.staffDiscordId}`,
        }) as unknown as Prisma.InputJsonValue,
      },
    });
    return this.toTicketRecord(updated);
  }

  async transferSupportTicket(input: {
    guildId: string;
    ticketId: string;
    department: string;
    departmentId?: string | null;
    actorDiscordId: string;
    actorUsername?: string | null;
  }): Promise<TicketRecordSummary | null> {
    await this.ensureServerControlColumns();
    const existing = await this.prisma.supportTicket.findFirst({
      where: { guildId: input.guildId, id: { equals: input.ticketId.trim(), mode: 'insensitive' } },
    });
    if (!existing) return null;
    const nextDept = input.department.trim().slice(0, 48) || existing.department;
    const updated = await this.prisma.supportTicket.update({
      where: { id: existing.id },
      data: {
        department: nextDept,
        ...(input.departmentId !== undefined ? { departmentId: input.departmentId?.trim() || null } : {}),
        lastActivityAt: new Date(),
        activityLog: this.nextActivityLog(existing.activityLog, {
          action: 'TICKET_TRANSFERRED',
          actorDiscordId: input.actorDiscordId,
          actorUsername: input.actorUsername?.trim() || null,
          detail: `Transferred from ${existing.department} to ${nextDept}`,
        }) as unknown as Prisma.InputJsonValue,
      },
    });
    return this.toTicketRecord(updated);
  }

  async setSupportTicketStatus(input: {
    guildId: string;
    ticketId: string;
    status: Exclude<TicketStatusKind, 'CLOSED'>;
    actorDiscordId: string;
    actorUsername?: string | null;
  }): Promise<TicketRecordSummary | null> {
    await this.ensureServerControlColumns();
    const existing = await this.prisma.supportTicket.findFirst({
      where: { guildId: input.guildId, id: { equals: input.ticketId.trim(), mode: 'insensitive' } },
    });
    if (!existing) return null;
    const updated = await this.prisma.supportTicket.update({
      where: { id: existing.id },
      data: {
        status: input.status,
        closedAt: null,
        lastActivityAt: new Date(),
        activityLog: this.nextActivityLog(existing.activityLog, {
          action: 'STATUS_CHANGED',
          actorDiscordId: input.actorDiscordId,
          actorUsername: input.actorUsername?.trim() || null,
          detail: `Status set to ${input.status}`,
        }) as unknown as Prisma.InputJsonValue,
      },
    });
    return this.toTicketRecord(updated);
  }

  async addSupportTicketNote(input: {
    guildId: string;
    ticketId: string;
    authorDiscordId: string;
    authorUsername: string;
    content: string;
  }): Promise<{ ticket: TicketRecordSummary; note: TicketStaffNote } | null> {
    await this.ensureServerControlColumns();
    const existing = await this.prisma.supportTicket.findFirst({
      where: { guildId: input.guildId, id: { equals: input.ticketId.trim(), mode: 'insensitive' } },
    });
    if (!existing) return null;
    const note: TicketStaffNote = {
      id: `NOTE-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
      authorDiscordId: input.authorDiscordId,
      authorUsername: input.authorUsername.trim() || input.authorDiscordId,
      content: input.content.trim().slice(0, 800),
      createdAt: new Date().toISOString(),
    };
    const notes = Array.isArray(existing.staffNotes)
      ? ([...existing.staffNotes] as unknown as TicketStaffNote[])
      : [];
    notes.push(note);
    const updated = await this.prisma.supportTicket.update({
      where: { id: existing.id },
      data: {
        staffNotes: notes.slice(-50) as unknown as Prisma.InputJsonValue,
        lastActivityAt: new Date(),
        activityLog: this.nextActivityLog(existing.activityLog, {
          action: 'STAFF_NOTE_ADDED',
          actorDiscordId: input.authorDiscordId,
          actorUsername: input.authorUsername,
          detail: 'Added internal staff-only note',
        }) as unknown as Prisma.InputJsonValue,
      },
    });
    return { ticket: this.toTicketRecord(updated), note };
  }

  async touchSupportTicketActivity(input: {
    guildId: string;
    ticketId: string;
    isStaffResponder?: boolean;
  }): Promise<void> {
    await this.ensureServerControlColumns();
    const existing = await this.prisma.supportTicket.findFirst({
      where: { guildId: input.guildId, id: { equals: input.ticketId.trim(), mode: 'insensitive' } },
      select: { id: true, firstResponseAt: true },
    });
    if (!existing) return;
    const now = new Date();
    await this.prisma.supportTicket.update({
      where: { id: existing.id },
      data: {
        lastActivityAt: now,
        inactivityRemindedAt: null,
        ...(input.isStaffResponder && !existing.firstResponseAt ? { firstResponseAt: now } : {}),
      },
    });
  }

  async markSupportTicketInactivityReminded(guildId: string, ticketId: string): Promise<void> {
    await this.ensureServerControlColumns();
    const existing = await this.prisma.supportTicket.findFirst({
      where: { guildId, id: { equals: ticketId.trim(), mode: 'insensitive' } },
      select: { id: true },
    });
    if (!existing) return;
    await this.prisma.supportTicket.update({
      where: { id: existing.id },
      data: { inactivityRemindedAt: new Date() },
    });
  }

  async updateSupportTicketPriority(input: {
    guildId: string;
    ticketId: string;
    priority: TicketPriority;
    actorDiscordId?: string;
    actorUsername?: string | null;
  }): Promise<TicketRecordSummary | null> {
    await this.ensureServerControlColumns();
    const existing = await this.prisma.supportTicket.findFirst({
      where: {
        guildId: input.guildId,
        id: { equals: input.ticketId.trim(), mode: 'insensitive' },
      },
    });
    if (!existing) return null;
    const prio = this.normalizePriority(input.priority);
    const updated = await this.prisma.supportTicket.update({
      where: { id: existing.id },
      data: {
        priority: prio,
        lastActivityAt: new Date(),
        activityLog: this.nextActivityLog(existing.activityLog, {
          action: 'PRIORITY_CHANGED',
          actorDiscordId: input.actorDiscordId ?? 'system',
          actorUsername: input.actorUsername ?? null,
          detail: `Priority set to ${prio}`,
        }) as unknown as Prisma.InputJsonValue,
      },
    });
    return this.toTicketRecord(updated);
  }

  async reopenSupportTicket(
    guildId: string,
    ticketId: string,
    actorDiscordId?: string,
    actorUsername?: string | null
  ): Promise<TicketRecordSummary | null> {
    await this.ensureServerControlColumns();
    const existing = await this.prisma.supportTicket.findFirst({
      where: {
        guildId,
        id: { equals: ticketId.trim(), mode: 'insensitive' },
      },
    });
    if (!existing) return null;
    const nextStatus = existing.assigneeDiscordId ? 'CLAIMED' : 'OPEN';
    const updated = await this.prisma.supportTicket.update({
      where: { id: existing.id },
      data: {
        status: nextStatus,
        closedAt: null,
        closeReason: null,
        inactivityRemindedAt: null,
        lastActivityAt: new Date(),
        activityLog: this.nextActivityLog(existing.activityLog, {
          action: 'TICKET_REOPENED',
          actorDiscordId: actorDiscordId ?? 'system',
          actorUsername: actorUsername ?? null,
          detail: `Ticket reopened (${nextStatus})`,
        }) as unknown as Prisma.InputJsonValue,
      },
    });
    return this.toTicketRecord(updated);
  }

  async closeSupportTicket(input: {
    guildId: string;
    ticketId: string;
    reason?: string | null;
    rating?: number | null;
    feedbackComment?: string | null;
    transcript?: TicketTranscriptMessage[] | null;
    actorDiscordId?: string;
    actorUsername?: string | null;
  }): Promise<TicketRecordSummary | null> {
    await this.ensureServerControlColumns();
    const existing = await this.prisma.supportTicket.findFirst({
      where: {
        guildId: input.guildId,
        id: { equals: input.ticketId.trim(), mode: 'insensitive' },
      },
    });
    if (!existing) return null;
    const cleanReason =
      input.reason !== undefined ? input.reason?.trim().slice(0, 240) || null : existing.closeReason;
    const now = new Date();
    const updated = await this.prisma.supportTicket.update({
      where: { id: existing.id },
      data: {
        status: 'CLOSED',
        closedAt: now,
        lastActivityAt: now,
        ...(input.reason !== undefined ? { closeReason: cleanReason } : {}),
        ...(typeof input.rating === 'number' && input.rating >= 1 && input.rating <= 5
          ? { feedbackRating: Math.round(input.rating) }
          : {}),
        ...(input.feedbackComment !== undefined
          ? { feedbackComment: input.feedbackComment?.trim().slice(0, 300) || null }
          : {}),
        ...(Array.isArray(input.transcript)
          ? { transcript: input.transcript.slice(-200) as unknown as Prisma.InputJsonValue }
          : {}),
        activityLog: this.nextActivityLog(existing.activityLog, {
          action: 'TICKET_CLOSED',
          actorDiscordId: input.actorDiscordId ?? 'system',
          actorUsername: input.actorUsername ?? null,
          detail: cleanReason ? `Closed: ${cleanReason}` : 'Ticket closed & archived',
        }) as unknown as Prisma.InputJsonValue,
      },
    });
    return this.toTicketRecord(updated);
  }

  async rateSupportTicket(input: {
    guildId: string;
    ticketId: string;
    rating: number;
    comment?: string | null;
  }): Promise<TicketRecordSummary | null> {
    await this.ensureServerControlColumns();
    const existing = await this.prisma.supportTicket.findFirst({
      where: {
        guildId: input.guildId,
        id: { equals: input.ticketId.trim(), mode: 'insensitive' },
      },
    });
    if (!existing) return null;
    const clampedRating = Math.max(1, Math.min(5, Math.round(input.rating)));
    const updated = await this.prisma.supportTicket.update({
      where: { id: existing.id },
      data: {
        feedbackRating: clampedRating,
        ...(input.comment !== undefined
          ? { feedbackComment: input.comment?.trim().slice(0, 300) || null }
          : {}),
        activityLog: this.nextActivityLog(existing.activityLog, {
          action: 'FEEDBACK_SUBMITTED',
          actorDiscordId: existing.creatorDiscordId,
          actorUsername: existing.creatorUsername ?? null,
          detail: `Rated ${clampedRating}/5 stars`,
        }) as unknown as Prisma.InputJsonValue,
      },
    });
    return this.toTicketRecord(updated);
  }

  async getBatuuloProfile(guildId: string, userId: string): Promise<BatuuloStoredProfile | null> {
    await this.ensureServerControlColumns();
    const row = await this.prisma.batuuloProfile.findUnique({
      where: { guildId_userId: { guildId, userId } },
    });
    if (!row) return null;
    return this.toBatuuloStoredProfile(row);
  }

  async listGuildBatuuloProfiles(guildId: string, limit = 100): Promise<BatuuloStoredProfile[]> {
    await this.ensureServerControlColumns();
    const rows = await this.prisma.batuuloProfile.findMany({
      where: { guildId },
      orderBy: { updatedAt: 'desc' },
      take: Math.max(1, Math.min(200, limit)),
    });
    return rows.map((row) => this.toBatuuloStoredProfile(row));
  }

  private toBatuuloStoredProfile(row: {
    guildId: string;
    userId: string;
    discordName: string;
    preferredName: string;
    gender: string;
    stage: string;
    turnsCount: number;
    lastFlavorIndex: number;
    facts: unknown;
    history: unknown;
    updatedAt: Date;
  }): BatuuloStoredProfile {
    const gender: BatuuloGenderKind =
      row.gender === 'male' || row.gender === 'female' ? row.gender : 'unknown';
    const stage: BatuuloStageKind =
      row.stage === 'awaiting_intro_answer' ||
      row.stage === 'declined_once' ||
      row.stage === 'declined_firmly' ||
      row.stage === 'acquainted'
        ? row.stage
        : 'first_contact';

    const facts = Array.isArray(row.facts)
      ? (row.facts as unknown[]).filter((f): f is string => typeof f === 'string')
      : [];
    const history = Array.isArray(row.history)
      ? (row.history as unknown[]).filter(
          (m): m is BatuuloStoredMessage =>
            Boolean(m) &&
            typeof m === 'object' &&
            ((m as BatuuloStoredMessage).role === 'user' ||
              (m as BatuuloStoredMessage).role === 'assistant') &&
            typeof (m as BatuuloStoredMessage).content === 'string'
        )
      : [];

    return {
      guildId: row.guildId,
      userId: row.userId,
      discordName: row.discordName,
      preferredName: row.preferredName,
      gender,
      stage,
      turnsCount: row.turnsCount,
      lastFlavorIndex: row.lastFlavorIndex,
      facts,
      history,
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  async upsertBatuuloProfile(profile: BatuuloStoredProfile): Promise<BatuuloStoredProfile> {
    await this.ensureServerControlColumns();
    const facts = Array.isArray(profile.facts) ? profile.facts.slice(-10) : [];
    const history = Array.isArray(profile.history) ? profile.history.slice(-20) : [];

    const row = await this.prisma.batuuloProfile.upsert({
      where: { guildId_userId: { guildId: profile.guildId, userId: profile.userId } },
      update: {
        discordName: profile.discordName.slice(0, 60),
        preferredName: profile.preferredName.slice(0, 60),
        gender: profile.gender,
        stage: profile.stage,
        turnsCount: profile.turnsCount,
        lastFlavorIndex: profile.lastFlavorIndex,
        facts: facts as unknown as Prisma.InputJsonValue,
        history: history as unknown as Prisma.InputJsonValue,
      },
      create: {
        guildId: profile.guildId,
        userId: profile.userId,
        discordName: profile.discordName.slice(0, 60),
        preferredName: profile.preferredName.slice(0, 60),
        gender: profile.gender,
        stage: profile.stage,
        turnsCount: profile.turnsCount,
        lastFlavorIndex: profile.lastFlavorIndex,
        facts: facts as unknown as Prisma.InputJsonValue,
        history: history as unknown as Prisma.InputJsonValue,
      },
    });

    return {
      guildId: row.guildId,
      userId: row.userId,
      discordName: row.discordName,
      preferredName: row.preferredName,
      gender: profile.gender,
      stage: profile.stage,
      turnsCount: row.turnsCount,
      lastFlavorIndex: row.lastFlavorIndex,
      facts,
      history,
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  async deleteBatuuloProfile(guildId: string, userId: string): Promise<void> {
    await this.ensureServerControlColumns();
    await this.prisma.batuuloProfile
      .delete({
        where: { guildId_userId: { guildId, userId } },
      })
      .catch(() => undefined);
  }
}
