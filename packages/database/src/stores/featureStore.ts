import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type {
  AdminAuditEvent,
  AdminEventSeverity,
  CommandUsageRecord,
  GamingProfileSummary,
  ModerationLogEntry,
  ScheduledWorkflowSummary,
  TicketRecordSummary,
} from '@cardoso/shared';
import { redactSensitiveData } from '../logger.js';

export interface WelcomeSettingsRecord {
  guildId: string;
  welcomeChannelId: string | null;
  welcomeMessage: string;
  goodbyeEnabled: boolean;
  goodbyeMessage: string;
  verifyRoleId: string | null;
  updatedAt: string;
}

export interface GuildChallengeRecord {
  id: string;
  guildId: string;
  title: string;
  goalMessages: number;
  rewardRoleId: string | null;
  createdBy: string;
  createdAt: string;
}

interface StoredFeatureData {
  moderationLogs: ModerationLogEntry[];
  raidShieldGuildIds: string[];
  welcomeSettings: WelcomeSettingsRecord[];
  tickets: TicketRecordSummary[];
  gamingProfiles: GamingProfileSummary[];
  challenges: GuildChallengeRecord[];
  workflows: ScheduledWorkflowSummary[];
  usageRecords: CommandUsageRecord[];
  auditEvents: AdminAuditEvent[];
}

const EMPTY_FEATURE_DATA: StoredFeatureData = {
  moderationLogs: [],
  raidShieldGuildIds: [],
  welcomeSettings: [],
  tickets: [],
  gamingProfiles: [],
  challenges: [],
  workflows: [],
  usageRecords: [],
  auditEvents: [],
};

export function calculateLevelFromXp(xp: number): number {
  if (xp <= 0) return 1;
  return Math.floor(Math.sqrt(xp / 100)) + 1;
}

function evaluateAchievements(profile: GamingProfileSummary): string[] {
  const badges = new Set(profile.achievements);
  if (profile.messagesCount >= 1) badges.add('First Spark');
  if (profile.level >= 3) badges.add('Rising Member');
  if (profile.level >= 5) badges.add('Community Pillar');
  if (profile.xp >= 1000) badges.add('1K XP Veteran');
  return Array.from(badges);
}

/**
 * Tenant-isolated persistent store for Phase 4 modular bot features:
 * Moderation logs, Welcome onboarding, Private Tickets, Gaming XP/Challenges,
 * and Automation scheduled workflows.
 */
export class FileFeatureDataStore {
  private readonly filePath: string;
  private writeQueue: Promise<void> = Promise.resolve();

  constructor(dataDir: string) {
    this.filePath = path.join(dataDir, 'feature-store.json');
  }

  private async readData(): Promise<StoredFeatureData> {
    try {
      const raw = await fs.readFile(this.filePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<StoredFeatureData>;
      return {
        moderationLogs: Array.isArray(parsed.moderationLogs) ? parsed.moderationLogs : [],
        raidShieldGuildIds: Array.isArray(parsed.raidShieldGuildIds) ? parsed.raidShieldGuildIds : [],
        welcomeSettings: Array.isArray(parsed.welcomeSettings) ? parsed.welcomeSettings : [],
        tickets: Array.isArray(parsed.tickets) ? parsed.tickets : [],
        gamingProfiles: Array.isArray(parsed.gamingProfiles) ? parsed.gamingProfiles : [],
        challenges: Array.isArray(parsed.challenges) ? parsed.challenges : [],
        workflows: Array.isArray(parsed.workflows) ? parsed.workflows : [],
        usageRecords: Array.isArray(parsed.usageRecords) ? parsed.usageRecords : [],
        auditEvents: Array.isArray(parsed.auditEvents) ? parsed.auditEvents : [],
      };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        return structuredClone(EMPTY_FEATURE_DATA);
      }
      throw error;
    }
  }

  private async mutate<T>(fn: (data: StoredFeatureData) => T | Promise<T>): Promise<T> {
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

  // ---- MODERATION ----
  async addModerationLog(input: {
    guildId: string;
    action: ModerationLogEntry['action'];
    targetDiscordId: string;
    actorDiscordId: string;
    reason: string;
  }): Promise<ModerationLogEntry> {
    return this.mutate((data) => {
      const entry: ModerationLogEntry = {
        id: `mod_${crypto.randomBytes(4).toString('hex')}`,
        guildId: input.guildId,
        action: input.action,
        targetDiscordId: input.targetDiscordId,
        actorDiscordId: input.actorDiscordId,
        reason: input.reason.slice(0, 300),
        createdAt: new Date().toISOString(),
      };
      data.moderationLogs.unshift(entry);
      if (data.moderationLogs.length > 5000) {
        data.moderationLogs = data.moderationLogs.slice(0, 5000);
      }
      return entry;
    });
  }

  async listModerationLogs(
    guildId: string,
    targetDiscordId?: string,
    limit = 25
  ): Promise<ModerationLogEntry[]> {
    const data = await this.readData();
    return data.moderationLogs
      .filter(
        (l) =>
          l.guildId === guildId && (!targetDiscordId || l.targetDiscordId === targetDiscordId)
      )
      .slice(0, limit);
  }

  async isRaidShieldEnabled(guildId: string): Promise<boolean> {
    const data = await this.readData();
    return data.raidShieldGuildIds.includes(guildId);
  }

  async setRaidShield(guildId: string, enabled: boolean): Promise<boolean> {
    return this.mutate((data) => {
      data.raidShieldGuildIds = data.raidShieldGuildIds.filter((id) => id !== guildId);
      if (enabled) {
        data.raidShieldGuildIds.push(guildId);
      }
      return enabled;
    });
  }

  // ---- WELCOME ----
  async getWelcomeSettings(guildId: string): Promise<WelcomeSettingsRecord> {
    const data = await this.readData();
    const existing = data.welcomeSettings.find((w) => w.guildId === guildId);
    if (existing) return existing;
    return {
      guildId,
      welcomeChannelId: null,
      welcomeMessage: 'Ku soo dhawoow {user} server-ka **{server}**! Waxaan hadda nahay {memberCount} xubnood.',
      goodbyeEnabled: false,
      goodbyeMessage: '{user} ayaa ka baxay **{server}**.',
      verifyRoleId: null,
      updatedAt: new Date().toISOString(),
    };
  }

  async saveWelcomeSettings(
    guildId: string,
    patch: Partial<Omit<WelcomeSettingsRecord, 'guildId' | 'updatedAt'>>
  ): Promise<WelcomeSettingsRecord> {
    return this.mutate((data) => {
      const current = data.welcomeSettings.find((w) => w.guildId === guildId);
      const next: WelcomeSettingsRecord = {
        guildId,
        welcomeChannelId: patch.welcomeChannelId ?? current?.welcomeChannelId ?? null,
        welcomeMessage:
          patch.welcomeMessage ??
          current?.welcomeMessage ??
          'Ku soo dhawoow {user} server-ka **{server}**! Waxaan hadda nahay {memberCount} xubnood.',
        goodbyeEnabled: patch.goodbyeEnabled ?? current?.goodbyeEnabled ?? false,
        goodbyeMessage:
          patch.goodbyeMessage ?? current?.goodbyeMessage ?? '{user} ayaa ka baxay **{server}**.',
        verifyRoleId: patch.verifyRoleId ?? current?.verifyRoleId ?? null,
        updatedAt: new Date().toISOString(),
      };
      data.welcomeSettings = data.welcomeSettings.filter((w) => w.guildId !== guildId);
      data.welcomeSettings.push(next);
      return next;
    });
  }

  // ---- TICKETS ----
  async createTicket(input: {
    guildId: string;
    department: string;
    subject: string;
    creatorDiscordId: string;
  }): Promise<TicketRecordSummary> {
    return this.mutate((data) => {
      const ticket: TicketRecordSummary = {
        id: `TKT-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
        guildId: input.guildId,
        department: input.department.trim().slice(0, 40) || 'General',
        subject: input.subject.trim().slice(0, 200),
        creatorDiscordId: input.creatorDiscordId,
        assigneeDiscordId: null,
        status: 'OPEN',
        feedbackRating: null,
        createdAt: new Date().toISOString(),
        closedAt: null,
      };
      data.tickets.unshift(ticket);
      return ticket;
    });
  }

  async claimTicket(
    guildId: string,
    ticketId: string,
    staffDiscordId: string
  ): Promise<TicketRecordSummary | null> {
    return this.mutate((data) => {
      const ticket = data.tickets.find(
        (t) => t.guildId === guildId && t.id.toUpperCase() === ticketId.toUpperCase()
      );
      if (!ticket || ticket.status === 'CLOSED') return null;
      ticket.assigneeDiscordId = staffDiscordId;
      ticket.status = 'CLAIMED';
      return ticket;
    });
  }

  async closeTicket(
    guildId: string,
    ticketId: string,
    rating?: number | null
  ): Promise<TicketRecordSummary | null> {
    return this.mutate((data) => {
      const ticket = data.tickets.find(
        (t) => t.guildId === guildId && t.id.toUpperCase() === ticketId.toUpperCase()
      );
      if (!ticket) return null;
      ticket.status = 'CLOSED';
      ticket.closedAt = new Date().toISOString();
      if (typeof rating === 'number' && rating >= 1 && rating <= 5) {
        ticket.feedbackRating = Math.round(rating);
      }
      return ticket;
    });
  }

  async listTickets(guildId: string, limit = 25): Promise<TicketRecordSummary[]> {
    const data = await this.readData();
    return data.tickets.filter((t) => t.guildId === guildId).slice(0, limit);
  }

  // ---- GAMING (XP, LEVELS, LEADERBOARD, CHALLENGES) ----
  async awardXp(input: {
    guildId: string;
    discordUserId: string;
    username: string;
    xpDelta: number;
    cooldownSeconds: number;
  }): Promise<{ profile: GamingProfileSummary; awarded: boolean; leveledUp: boolean }> {
    return this.mutate((data) => {
      const now = Date.now();
      let profile = data.gamingProfiles.find(
        (p) => p.guildId === input.guildId && p.discordUserId === input.discordUserId
      );

      if (!profile) {
        profile = {
          guildId: input.guildId,
          discordUserId: input.discordUserId,
          username: input.username,
          xp: 0,
          level: 1,
          messagesCount: 0,
          achievements: [],
          lastXpAt: null,
        };
        data.gamingProfiles.push(profile);
      }

      profile.username = input.username;
      const lastMs = profile.lastXpAt ? Date.parse(profile.lastXpAt) : 0;
      const cooldownMs = Math.max(0, input.cooldownSeconds) * 1000;

      if (lastMs && now - lastMs < cooldownMs) {
        return { profile: { ...profile }, awarded: false, leveledUp: false };
      }

      const prevLevel = profile.level;
      profile.xp += Math.max(1, input.xpDelta);
      profile.messagesCount += 1;
      profile.level = calculateLevelFromXp(profile.xp);
      profile.achievements = evaluateAchievements(profile);
      profile.lastXpAt = new Date(now).toISOString();

      return {
        profile: { ...profile },
        awarded: true,
        leveledUp: profile.level > prevLevel,
      };
    });
  }

  async getGamingProfile(
    guildId: string,
    discordUserId: string
  ): Promise<GamingProfileSummary | null> {
    const data = await this.readData();
    return (
      data.gamingProfiles.find(
        (p) => p.guildId === guildId && p.discordUserId === discordUserId
      ) ?? null
    );
  }

  async getLeaderboard(guildId: string, limit = 10): Promise<GamingProfileSummary[]> {
    const data = await this.readData();
    return data.gamingProfiles
      .filter((p) => p.guildId === guildId)
      .sort((a, b) => b.xp - a.xp)
      .slice(0, limit);
  }

  async createChallenge(input: {
    guildId: string;
    title: string;
    goalMessages: number;
    rewardRoleId?: string | null;
    createdBy: string;
  }): Promise<GuildChallengeRecord> {
    return this.mutate((data) => {
      const challenge: GuildChallengeRecord = {
        id: `chl_${crypto.randomBytes(3).toString('hex')}`,
        guildId: input.guildId,
        title: input.title.trim().slice(0, 100),
        goalMessages: Math.max(1, Math.min(100000, Math.round(input.goalMessages))),
        rewardRoleId: input.rewardRoleId ?? null,
        createdBy: input.createdBy,
        createdAt: new Date().toISOString(),
      };
      data.challenges.unshift(challenge);
      return challenge;
    });
  }

  async listChallenges(guildId: string): Promise<GuildChallengeRecord[]> {
    const data = await this.readData();
    return data.challenges.filter((c) => c.guildId === guildId);
  }

  // ---- AUTOMATION WORKFLOWS ----
  async createWorkflow(input: {
    guildId: string;
    channelId: string;
    intervalMinutes: number;
    message: string;
    createdBy: string;
    maxActiveWorkflows?: number;
  }): Promise<ScheduledWorkflowSummary> {
    return this.mutate((data) => {
      const guildCount = data.workflows.filter((w) => w.guildId === input.guildId).length;
      const cap = input.maxActiveWorkflows ?? 25;
      if (guildCount >= cap) {
        throw new Error(`Workflow guardrail cap (${cap}) reached for this server.`);
      }

      const workflow: ScheduledWorkflowSummary = {
        id: `wf_${crypto.randomBytes(3).toString('hex')}`,
        guildId: input.guildId,
        channelId: input.channelId,
        intervalMinutes: Math.max(5, Math.min(10080, Math.round(input.intervalMinutes))),
        message: input.message.trim().slice(0, 1500),
        enabled: true,
        createdBy: input.createdBy,
        lastRunAt: null,
        runCount: 0,
        createdAt: new Date().toISOString(),
      };
      data.workflows.unshift(workflow);
      return workflow;
    });
  }

  async listWorkflows(guildId: string): Promise<ScheduledWorkflowSummary[]> {
    const data = await this.readData();
    return data.workflows.filter((w) => w.guildId === guildId);
  }

  async toggleWorkflow(
    guildId: string,
    workflowId: string,
    enabled: boolean
  ): Promise<ScheduledWorkflowSummary | null> {
    return this.mutate((data) => {
      const wf = data.workflows.find((w) => w.guildId === guildId && w.id === workflowId);
      if (!wf) return null;
      wf.enabled = enabled;
      return { ...wf };
    });
  }

  async listDueWorkflows(nowMs = Date.now()): Promise<ScheduledWorkflowSummary[]> {
    const data = await this.readData();
    return data.workflows.filter((w) => {
      if (!w.enabled) return false;
      if (!w.lastRunAt) return true;
      const lastMs = Date.parse(w.lastRunAt);
      return nowMs - lastMs >= w.intervalMinutes * 60_000;
    });
  }

  async markWorkflowRan(guildId: string, workflowId: string): Promise<void> {
    await this.mutate((data) => {
      const wf = data.workflows.find((w) => w.guildId === guildId && w.id === workflowId);
      if (wf) {
        wf.lastRunAt = new Date().toISOString();
        wf.runCount += 1;
      }
    });
  }

  // ---- USAGE & PRIVACY-CONSCIOUS ANALYTICS (PHASE 6) ----
  async recordCommandUsage(input: {
    guildId: string;
    botId: string;
    commandName: string;
    latencyMs: number;
  }): Promise<CommandUsageRecord> {
    return this.mutate((data) => {
      const record: CommandUsageRecord = {
        id: `use_${crypto.randomBytes(4).toString('hex')}`,
        guildId: input.guildId,
        botId: input.botId,
        commandName: input.commandName.slice(0, 60),
        latencyMs: Math.max(0, Math.round(input.latencyMs)),
        createdAt: new Date().toISOString(),
      };
      data.usageRecords.unshift(record);
      if (data.usageRecords.length > 10000) {
        data.usageRecords = data.usageRecords.slice(0, 10000);
      }
      return record;
    });
  }

  async listCommandUsage(guildId: string, periodDays = 30): Promise<CommandUsageRecord[]> {
    const data = await this.readData();
    const cutoffMs = Date.now() - Math.max(1, periodDays) * 24 * 60 * 60 * 1000;
    return data.usageRecords.filter(
      (r) => r.guildId === guildId && Date.parse(r.createdAt) >= cutoffMs
    );
  }

  async purgeModerationLogs(guildId: string): Promise<number> {
    return this.mutate((data) => {
      const before = data.moderationLogs.length;
      data.moderationLogs = data.moderationLogs.filter((l) => l.guildId !== guildId);
      return before - data.moderationLogs.length;
    });
  }

  // ---- PHASE 7: REDACTED SECURITY & SYSTEM AUDIT LOGS + GLOBAL ROLLUPS ----
  async recordAuditEvent(input: {
    severity: AdminEventSeverity;
    category: AdminAuditEvent['category'];
    action: string;
    actorUserId?: string | null;
    targetId?: string | null;
    message: string;
  }): Promise<AdminAuditEvent> {
    const safeMessage = String(redactSensitiveData(input.message)).slice(0, 400);
    return this.mutate((data) => {
      const event: AdminAuditEvent = {
        id: `aud_${crypto.randomBytes(5).toString('hex')}`,
        severity: input.severity,
        category: input.category,
        action: input.action.slice(0, 80),
        actorUserId: input.actorUserId ?? null,
        targetId: input.targetId ?? null,
        message: safeMessage,
        createdAt: new Date().toISOString(),
      };
      data.auditEvents.unshift(event);
      if (data.auditEvents.length > 1000) {
        data.auditEvents = data.auditEvents.slice(0, 1000);
      }
      return event;
    });
  }

  async listAuditEvents(
    limit = 100,
    severity?: AdminEventSeverity | 'all'
  ): Promise<AdminAuditEvent[]> {
    const data = await this.readData();
    const filtered =
      severity && severity !== 'all'
        ? data.auditEvents.filter((e) => e.severity === severity)
        : data.auditEvents;
    return filtered.slice(0, Math.max(1, Math.min(250, limit)));
  }

  async getGlobalAnalyticsSnapshot(periodDays = 30): Promise<{
    commandsTotal: number;
    moderationTotal: number;
    openTicketsTotal: number;
    securityEventsTotal: number;
    byGuild: Map<string, { commands: number; moderation: number; openTickets: number }>;
  }> {
    const data = await this.readData();
    const cutoffMs = Date.now() - Math.max(1, periodDays) * 24 * 60 * 60 * 1000;
    const byGuild = new Map<string, { commands: number; moderation: number; openTickets: number }>();

    const ensure = (guildId: string) => {
      let row = byGuild.get(guildId);
      if (!row) {
        row = { commands: 0, moderation: 0, openTickets: 0 };
        byGuild.set(guildId, row);
      }
      return row;
    };

    let commandsTotal = 0;
    for (const r of data.usageRecords) {
      if (Date.parse(r.createdAt) >= cutoffMs) {
        commandsTotal += 1;
        ensure(r.guildId).commands += 1;
      }
    }

    for (const l of data.moderationLogs) {
      ensure(l.guildId).moderation += 1;
    }

    let openTicketsTotal = 0;
    for (const t of data.tickets) {
      if (t.status !== 'CLOSED') {
        openTicketsTotal += 1;
        ensure(t.guildId).openTickets += 1;
      }
    }

    const securityEventsTotal = data.auditEvents.filter(
      (e) => e.severity === 'security' || e.severity === 'error'
    ).length;

    return {
      commandsTotal,
      moderationTotal: data.moderationLogs.length,
      openTicketsTotal,
      securityEventsTotal,
      byGuild,
    };
  }
}
