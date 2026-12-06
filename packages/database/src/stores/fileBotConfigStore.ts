import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import {
  CARDOSO_BOTS,
  type BatuuloStoredProfile,
  type BotConfigValues,
  type ServerBotModuleState,
  type StorageEngineKind,
  type TicketActivityEntry,
  type TicketFormType,
  type TicketPriority,
  type TicketRecordSummary,
  type TicketStaffNote,
  type TicketStatusKind,
  type TicketTranscriptMessage,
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
  tickets: TicketRecordSummary[];
  batuuloProfiles: BatuuloStoredProfile[];
}

const EMPTY_DATA: FileBotStoreData = {
  servers: [],
  modules: [],
  tickets: [],
  batuuloProfiles: [],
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
        tickets: Array.isArray(parsed.tickets) ? parsed.tickets : [],
        batuuloProfiles: Array.isArray(parsed.batuuloProfiles) ? parsed.batuuloProfiles : [],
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
      let lastRenameErr: unknown;
      for (let attempt = 0; attempt < 5; attempt += 1) {
        try {
          await fs.rename(tempPath, this.filePath);
          lastRenameErr = undefined;
          break;
        } catch (err) {
          const code = (err as NodeJS.ErrnoException).code;
          lastRenameErr = err;
          if ((code === 'EPERM' || code === 'EBUSY' || code === 'EACCES') && attempt < 4) {
            await new Promise((resolve) => setTimeout(resolve, 40 * (attempt + 1)));
            continue;
          }
          break;
        }
      }
      if (lastRenameErr) {
        await fs.unlink(tempPath).catch(() => undefined);
        throw lastRenameErr;
      }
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

  private normalizePriority(raw?: string | null): TicketPriority {
    const upper = (raw ?? 'NORMAL').toUpperCase();
    if (upper === 'LOW' || upper === 'HIGH' || upper === 'URGENT') return upper;
    return 'NORMAL';
  }

  private appendActivity(
    ticket: TicketRecordSummary,
    entry: Omit<TicketActivityEntry, 'createdAt'>
  ): void {
    const list = Array.isArray(ticket.activityLog) ? ticket.activityLog : [];
    list.push({
      ...entry,
      createdAt: new Date().toISOString(),
    });
    ticket.activityLog = list.slice(-60);
    ticket.updatedAt = new Date().toISOString();
    ticket.lastActivityAt = ticket.updatedAt;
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
    return this.mutate((data) => {
      const guildTickets = data.tickets.filter((t) => t.guildId === input.guildId);
      const maxNum = guildTickets.reduce((max, t) => Math.max(max, t.ticketNumber ?? 0), 0);
      const nextNum = Math.max(maxNum + 1, guildTickets.length + 1);
      const paddedNum = String(nextNum).padStart(4, '0');
      const suffix = crypto.randomBytes(2).toString('hex').toUpperCase();
      const now = new Date().toISOString();

      const ticket: TicketRecordSummary = {
        id: `TKT-${paddedNum}${suffix}`,
        ticketNumber: nextNum,
        guildId: input.guildId,
        channelId: input.channelId?.trim() || null,
        controlMessageId: input.controlMessageId?.trim() || null,
        department: input.department.trim().slice(0, 48) || 'Caawinaad',
        departmentId: input.departmentId?.trim() || null,
        formType: input.formType ?? 'general',
        subject: input.subject.trim().slice(0, 200) || 'Support Request',
        details: input.details?.trim().slice(0, 1500) || null,
        reportedTarget: input.reportedTarget?.trim().slice(0, 120) || null,
        reportReason: input.reportReason?.trim().slice(0, 200) || null,
        evidenceUrl: input.evidenceUrl?.trim().slice(0, 400) || null,
        priority: this.normalizePriority(input.priority),
        creatorDiscordId: input.creatorDiscordId,
        creatorUsername: input.creatorUsername?.trim() || null,
        assigneeDiscordId: null,
        assigneeUsername: null,
        status: 'OPEN',
        feedbackRating: null,
        feedbackComment: null,
        closeReason: null,
        staffNotes: [],
        activityLog: [
          {
            action: 'TICKET_CREATED',
            actorDiscordId: input.creatorDiscordId,
            actorUsername: input.creatorUsername?.trim() || null,
            detail: `Opened ticket #${paddedNum} in ${input.department.trim() || 'Caawinaad'}`,
            createdAt: now,
          },
        ],
        transcript: null,
        firstResponseAt: null,
        lastActivityAt: now,
        inactivityRemindedAt: null,
        createdAt: now,
        updatedAt: now,
        closedAt: null,
      };
      data.tickets.unshift(ticket);
      if (data.tickets.length > 5000) {
        data.tickets = data.tickets.slice(0, 5000);
      }
      return ticket;
    });
  }

  async setSupportTicketControlMessage(input: {
    guildId: string;
    ticketId: string;
    channelId?: string | null;
    controlMessageId: string;
  }): Promise<TicketRecordSummary | null> {
    return this.mutate((data) => {
      const target = input.ticketId.trim().toUpperCase();
      const ticket = data.tickets.find(
        (t) => t.guildId === input.guildId && t.id.toUpperCase() === target
      );
      if (!ticket) return null;
      if (input.channelId !== undefined) {
        ticket.channelId = input.channelId?.trim() || ticket.channelId || null;
      }
      ticket.controlMessageId = input.controlMessageId.trim();
      ticket.updatedAt = new Date().toISOString();
      return ticket;
    });
  }

  async getSupportTicket(guildId: string, ticketId: string): Promise<TicketRecordSummary | null> {
    const data = await this.readData();
    const target = ticketId.trim().toUpperCase();
    return (
      data.tickets.find((t) => t.guildId === guildId && t.id.toUpperCase() === target) ?? null
    );
  }

  async getSupportTicketByChannel(
    guildId: string,
    channelId: string
  ): Promise<TicketRecordSummary | null> {
    const data = await this.readData();
    const cleanChannelId = channelId.trim();
    if (!cleanChannelId) return null;
    return (
      data.tickets.find((t) => t.guildId === guildId && t.channelId === cleanChannelId) ?? null
    );
  }

  async listSupportTickets(guildId: string, limit = 50): Promise<TicketRecordSummary[]> {
    const data = await this.readData();
    return data.tickets
      .filter((t) => t.guildId === guildId)
      .slice(0, Math.max(1, Math.min(200, limit)));
  }

  async listActiveSupportTicketsAllGuilds(): Promise<TicketRecordSummary[]> {
    const data = await this.readData();
    return data.tickets.filter((t) => t.status !== 'CLOSED');
  }

  async listAllOpenSupportTicketCounts(): Promise<Map<string, number>> {
    const data = await this.readData();
    const counts = new Map<string, number>();
    for (const t of data.tickets) {
      if (t.status !== 'CLOSED') {
        counts.set(t.guildId, (counts.get(t.guildId) ?? 0) + 1);
      }
    }
    return counts;
  }

  async countOpenSupportTicketsByUser(
    guildId: string,
    creatorDiscordId: string
  ): Promise<number> {
    const data = await this.readData();
    return data.tickets.filter(
      (t) =>
        t.guildId === guildId &&
        t.creatorDiscordId === creatorDiscordId &&
        t.status !== 'CLOSED'
    ).length;
  }

  async claimSupportTicket(input: {
    guildId: string;
    ticketId: string;
    staffDiscordId: string;
    staffUsername?: string | null;
  }): Promise<TicketRecordSummary | null> {
    return this.mutate((data) => {
      const target = input.ticketId.trim().toUpperCase();
      const ticket = data.tickets.find(
        (t) => t.guildId === input.guildId && t.id.toUpperCase() === target
      );
      if (!ticket || ticket.status === 'CLOSED') return null;
      ticket.assigneeDiscordId = input.staffDiscordId;
      ticket.assigneeUsername = input.staffUsername?.trim() || ticket.assigneeUsername || null;
      ticket.status = 'CLAIMED';
      if (!ticket.firstResponseAt) {
        ticket.firstResponseAt = new Date().toISOString();
      }
      this.appendActivity(ticket, {
        action: 'TICKET_CLAIMED',
        actorDiscordId: input.staffDiscordId,
        actorUsername: input.staffUsername?.trim() || null,
        detail: `Claimed by ${input.staffUsername?.trim() || input.staffDiscordId}`,
      });
      return ticket;
    });
  }

  async unclaimSupportTicket(input: {
    guildId: string;
    ticketId: string;
    actorDiscordId: string;
    actorUsername?: string | null;
  }): Promise<TicketRecordSummary | null> {
    return this.mutate((data) => {
      const target = input.ticketId.trim().toUpperCase();
      const ticket = data.tickets.find(
        (t) => t.guildId === input.guildId && t.id.toUpperCase() === target
      );
      if (!ticket || ticket.status === 'CLOSED') return null;
      ticket.assigneeDiscordId = null;
      ticket.assigneeUsername = null;
      ticket.status = 'OPEN';
      this.appendActivity(ticket, {
        action: 'TICKET_UNCLAIMED',
        actorDiscordId: input.actorDiscordId,
        actorUsername: input.actorUsername?.trim() || null,
        detail: 'Returned ticket to unassigned OPEN queue',
      });
      return ticket;
    });
  }

  async assignSupportTicket(input: {
    guildId: string;
    ticketId: string;
    staffDiscordId: string;
    staffUsername?: string | null;
    actorDiscordId: string;
    actorUsername?: string | null;
  }): Promise<TicketRecordSummary | null> {
    return this.mutate((data) => {
      const target = input.ticketId.trim().toUpperCase();
      const ticket = data.tickets.find(
        (t) => t.guildId === input.guildId && t.id.toUpperCase() === target
      );
      if (!ticket || ticket.status === 'CLOSED') return null;
      ticket.assigneeDiscordId = input.staffDiscordId;
      ticket.assigneeUsername = input.staffUsername?.trim() || null;
      ticket.status = 'CLAIMED';
      if (!ticket.firstResponseAt) {
        ticket.firstResponseAt = new Date().toISOString();
      }
      this.appendActivity(ticket, {
        action: 'TICKET_ASSIGNED',
        actorDiscordId: input.actorDiscordId,
        actorUsername: input.actorUsername?.trim() || null,
        detail: `Assigned to ${input.staffUsername?.trim() || input.staffDiscordId}`,
      });
      return ticket;
    });
  }

  async transferSupportTicket(input: {
    guildId: string;
    ticketId: string;
    department: string;
    departmentId?: string | null;
    actorDiscordId: string;
    actorUsername?: string | null;
  }): Promise<TicketRecordSummary | null> {
    return this.mutate((data) => {
      const target = input.ticketId.trim().toUpperCase();
      const ticket = data.tickets.find(
        (t) => t.guildId === input.guildId && t.id.toUpperCase() === target
      );
      if (!ticket) return null;
      const prevDept = ticket.department;
      ticket.department = input.department.trim().slice(0, 48) || ticket.department;
      if (input.departmentId !== undefined) {
        ticket.departmentId = input.departmentId?.trim() || null;
      }
      this.appendActivity(ticket, {
        action: 'TICKET_TRANSFERRED',
        actorDiscordId: input.actorDiscordId,
        actorUsername: input.actorUsername?.trim() || null,
        detail: `Transferred from ${prevDept} to ${ticket.department}`,
      });
      return ticket;
    });
  }

  async setSupportTicketStatus(input: {
    guildId: string;
    ticketId: string;
    status: Exclude<TicketStatusKind, 'CLOSED'>;
    actorDiscordId: string;
    actorUsername?: string | null;
  }): Promise<TicketRecordSummary | null> {
    return this.mutate((data) => {
      const target = input.ticketId.trim().toUpperCase();
      const ticket = data.tickets.find(
        (t) => t.guildId === input.guildId && t.id.toUpperCase() === target
      );
      if (!ticket) return null;
      ticket.status = input.status;
      ticket.closedAt = null;
      this.appendActivity(ticket, {
        action: 'STATUS_CHANGED',
        actorDiscordId: input.actorDiscordId,
        actorUsername: input.actorUsername?.trim() || null,
        detail: `Status set to ${input.status}`,
      });
      return ticket;
    });
  }

  async addSupportTicketNote(input: {
    guildId: string;
    ticketId: string;
    authorDiscordId: string;
    authorUsername: string;
    content: string;
  }): Promise<{ ticket: TicketRecordSummary; note: TicketStaffNote } | null> {
    return this.mutate((data) => {
      const target = input.ticketId.trim().toUpperCase();
      const ticket = data.tickets.find(
        (t) => t.guildId === input.guildId && t.id.toUpperCase() === target
      );
      if (!ticket) return null;
      const note: TicketStaffNote = {
        id: `NOTE-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
        authorDiscordId: input.authorDiscordId,
        authorUsername: input.authorUsername.trim() || input.authorDiscordId,
        content: input.content.trim().slice(0, 800),
        createdAt: new Date().toISOString(),
      };
      const notes = Array.isArray(ticket.staffNotes) ? ticket.staffNotes : [];
      notes.push(note);
      ticket.staffNotes = notes.slice(-50);
      this.appendActivity(ticket, {
        action: 'STAFF_NOTE_ADDED',
        actorDiscordId: input.authorDiscordId,
        actorUsername: input.authorUsername,
        detail: 'Added internal staff-only note',
      });
      return { ticket, note };
    });
  }

  async touchSupportTicketActivity(input: {
    guildId: string;
    ticketId: string;
    isStaffResponder?: boolean;
  }): Promise<void> {
    await this.mutate((data) => {
      const target = input.ticketId.trim().toUpperCase();
      const ticket = data.tickets.find(
        (t) => t.guildId === input.guildId && t.id.toUpperCase() === target
      );
      if (!ticket) return;
      const now = new Date().toISOString();
      ticket.lastActivityAt = now;
      ticket.updatedAt = now;
      ticket.inactivityRemindedAt = null;
      if (input.isStaffResponder && !ticket.firstResponseAt) {
        ticket.firstResponseAt = now;
      }
    });
  }

  async markSupportTicketInactivityReminded(guildId: string, ticketId: string): Promise<void> {
    await this.mutate((data) => {
      const target = ticketId.trim().toUpperCase();
      const ticket = data.tickets.find(
        (t) => t.guildId === guildId && t.id.toUpperCase() === target
      );
      if (!ticket) return;
      ticket.inactivityRemindedAt = new Date().toISOString();
    });
  }

  async updateSupportTicketPriority(input: {
    guildId: string;
    ticketId: string;
    priority: TicketPriority;
    actorDiscordId?: string;
    actorUsername?: string | null;
  }): Promise<TicketRecordSummary | null> {
    return this.mutate((data) => {
      const target = input.ticketId.trim().toUpperCase();
      const ticket = data.tickets.find(
        (t) => t.guildId === input.guildId && t.id.toUpperCase() === target
      );
      if (!ticket) return null;
      ticket.priority = this.normalizePriority(input.priority);
      this.appendActivity(ticket, {
        action: 'PRIORITY_CHANGED',
        actorDiscordId: input.actorDiscordId ?? 'system',
        actorUsername: input.actorUsername ?? null,
        detail: `Priority set to ${ticket.priority}`,
      });
      return ticket;
    });
  }

  async reopenSupportTicket(
    guildId: string,
    ticketId: string,
    actorDiscordId?: string,
    actorUsername?: string | null
  ): Promise<TicketRecordSummary | null> {
    return this.mutate((data) => {
      const target = ticketId.trim().toUpperCase();
      const ticket = data.tickets.find(
        (t) => t.guildId === guildId && t.id.toUpperCase() === target
      );
      if (!ticket) return null;
      ticket.status = ticket.assigneeDiscordId ? 'CLAIMED' : 'OPEN';
      ticket.closedAt = null;
      ticket.closeReason = null;
      ticket.inactivityRemindedAt = null;
      this.appendActivity(ticket, {
        action: 'TICKET_REOPENED',
        actorDiscordId: actorDiscordId ?? 'system',
        actorUsername: actorUsername ?? null,
        detail: `Ticket reopened (${ticket.status})`,
      });
      return ticket;
    });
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
    return this.mutate((data) => {
      const target = input.ticketId.trim().toUpperCase();
      const ticket = data.tickets.find(
        (t) => t.guildId === input.guildId && t.id.toUpperCase() === target
      );
      if (!ticket) return null;
      ticket.status = 'CLOSED';
      ticket.closedAt = new Date().toISOString();
      if (input.reason !== undefined) {
        ticket.closeReason = input.reason?.trim().slice(0, 240) || null;
      }
      if (typeof input.rating === 'number' && input.rating >= 1 && input.rating <= 5) {
        ticket.feedbackRating = Math.round(input.rating);
      }
      if (input.feedbackComment !== undefined) {
        ticket.feedbackComment = input.feedbackComment?.trim().slice(0, 300) || null;
      }
      if (Array.isArray(input.transcript)) {
        ticket.transcript = input.transcript.slice(-200);
      }
      this.appendActivity(ticket, {
        action: 'TICKET_CLOSED',
        actorDiscordId: input.actorDiscordId ?? 'system',
        actorUsername: input.actorUsername ?? null,
        detail: ticket.closeReason ? `Closed: ${ticket.closeReason}` : 'Ticket closed & archived',
      });
      return ticket;
    });
  }

  async rateSupportTicket(input: {
    guildId: string;
    ticketId: string;
    rating: number;
    comment?: string | null;
  }): Promise<TicketRecordSummary | null> {
    return this.mutate((data) => {
      const target = input.ticketId.trim().toUpperCase();
      const ticket = data.tickets.find(
        (t) => t.guildId === input.guildId && t.id.toUpperCase() === target
      );
      if (!ticket) return null;
      ticket.feedbackRating = Math.max(1, Math.min(5, Math.round(input.rating)));
      if (input.comment !== undefined) {
        ticket.feedbackComment = input.comment?.trim().slice(0, 300) || null;
      }
      this.appendActivity(ticket, {
        action: 'FEEDBACK_SUBMITTED',
        actorDiscordId: ticket.creatorDiscordId,
        actorUsername: ticket.creatorUsername ?? null,
        detail: `Rated ${ticket.feedbackRating}/5 stars`,
      });
      return ticket;
    });
  }

  async getBatuuloProfile(guildId: string, userId: string): Promise<BatuuloStoredProfile | null> {
    const data = await this.readData();
    return (
      data.batuuloProfiles.find((p) => p.guildId === guildId && p.userId === userId) ?? null
    );
  }

  async listGuildBatuuloProfiles(guildId: string, limit = 100): Promise<BatuuloStoredProfile[]> {
    const data = await this.readData();
    return data.batuuloProfiles
      .filter((p) => p.guildId === guildId)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .slice(0, Math.max(1, Math.min(200, limit)));
  }

  async upsertBatuuloProfile(profile: BatuuloStoredProfile): Promise<BatuuloStoredProfile> {
    return this.mutate((data) => {
      const normalized: BatuuloStoredProfile = {
        ...profile,
        facts: Array.isArray(profile.facts) ? profile.facts.slice(-10) : [],
        history: Array.isArray(profile.history) ? profile.history.slice(-20) : [],
        updatedAt: profile.updatedAt || new Date().toISOString(),
      };
      const idx = data.batuuloProfiles.findIndex(
        (p) => p.guildId === normalized.guildId && p.userId === normalized.userId
      );
      if (idx >= 0) {
        data.batuuloProfiles[idx] = normalized;
      } else {
        data.batuuloProfiles.push(normalized);
        if (data.batuuloProfiles.length > 1000) {
          data.batuuloProfiles.sort((a, b) => a.updatedAt.localeCompare(b.updatedAt));
          data.batuuloProfiles.splice(0, data.batuuloProfiles.length - 1000);
        }
      }
      return normalized;
    });
  }

  async deleteBatuuloProfile(guildId: string, userId: string): Promise<void> {
    await this.mutate((data) => {
      data.batuuloProfiles = data.batuuloProfiles.filter(
        (p) => !(p.guildId === guildId && p.userId === userId)
      );
    });
  }
}
