import { Router } from 'express';
import {
  buildDiscordBotInviteUrl,
  type BotConfigStore,
  type FileFeatureDataStore,
} from '@cardoso/database';
import type {
  CustomerDashboardOverviewResponse,
  DashboardServerSummary,
  GuildAnalyticsResponse,
  GuildTicketsOverviewResponse,
  ModerationLogEntry,
  TicketRecordSummary,
  TicketSettingsInput,
} from '@cardoso/shared';
import {
  QURAN_LIVE_RADIOS,
  QURAN_RECITERS,
  QURAN_SURAHS,
  RADIO_PRESETS,
  searchAuthorizedMusic,
} from '@cardoso/voice';
import { z } from 'zod';
import {
  createRequireGuildAccessMiddleware,
  requireAuth,
  type AuthenticatedRequest,
} from '../auth/middleware.js';
import type { AuthStore } from '../auth/store.js';
import type { ApiConfig } from '../config.js';

const aiSettingsSchema = z.object({
  enabled: z.boolean(),
  personality: z.enum(['helpful-global', 'formal', 'community', 'coder']),
  memoryRetentionDays: z.number().int().min(1).max(90),
  fallbackToOllama: z.boolean(),
});

const mediaSettingsSchema = z.object({
  music: z.object({
    enabled: z.boolean(),
    defaultVolume: z.number().int().min(10).max(150),
    defaultLoopMode: z.enum(['off', 'track', 'queue']),
    defaultRadioStation: z.enum(['lofi', 'chill', 'pop', 'jazz', 'quran', 'somali']),
  }),
  quran: z.object({
    enabled: z.boolean(),
    defaultReciter: z.enum([
      'alafasy',
      'abdulbasit',
      'sudais',
      'maher',
      'ghamdi',
      'dosari',
      'minshawi',
      'husary',
    ]),
    defaultRadioStation: z.enum(['abdulbasit', 'sudais', 'maher', 'minshawi', 'somali']),
    defaultVolume: z.number().int().min(10).max(150),
    autoNextSurah: z.boolean(),
  }),
});

const moderationActionFilterSchema = z.enum([
  'ALL',
  'WARN',
  'TIMEOUT',
  'KICK',
  'BAN',
  'ANTI_SPAM',
  'ANTI_RAID',
  'ANTI_PHISHING',
]);

const ticketSettingsSchema = z.object({
  enabled: z.boolean(),
  departments: z.string().trim().min(2).max(240),
  categoryId: z.string().trim().max(32).default(''),
  staffRoleId: z.string().trim().max(32).default(''),
  logChannelId: z.string().trim().max(32).default(''),
  maxOpenPerUser: z.number().int().min(1).max(5),
  panelTitle: z.string().trim().min(2).max(100),
  panelDescription: z.string().trim().min(4).max(380),
  welcomeMessage: z.string().trim().min(4).max(380),
  collectFeedback: z.boolean(),
});

const patchTicketSchema = z.object({
  action: z.enum(['close', 'reopen', 'priority']),
  reason: z.string().trim().max(240).optional(),
  priority: z.enum(['LOW', 'NORMAL', 'HIGH', 'URGENT']).optional(),
});

function mergeGuildTickets(
  primary: TicketRecordSummary[],
  secondary: TicketRecordSummary[]
): TicketRecordSummary[] {
  const seen = new Set(primary.map((t) => t.id));
  return [...primary, ...secondary.filter((t) => !seen.has(t.id))].sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt)
  );
}

function toTicketSettingsInput(
  mod: { enabled: boolean; config: Record<string, string | number | boolean> } | null
): TicketSettingsInput {
  const cfg = mod?.config ?? {};
  const rawMax = Number(cfg.maxOpenPerUser ?? 2);
  return {
    enabled: Boolean(mod?.enabled),
    departments:
      typeof cfg.departments === 'string' && cfg.departments.trim()
        ? cfg.departments.trim()
        : 'General, Technical, Reports, Billing',
    categoryId: typeof cfg.categoryId === 'string' ? cfg.categoryId.trim() : '',
    staffRoleId: typeof cfg.staffRoleId === 'string' ? cfg.staffRoleId.trim() : '',
    logChannelId: typeof cfg.logChannelId === 'string' ? cfg.logChannelId.trim() : '',
    maxOpenPerUser: Number.isFinite(rawMax) ? Math.max(1, Math.min(5, Math.round(rawMax))) : 2,
    panelTitle:
      typeof cfg.panelTitle === 'string' && cfg.panelTitle.trim()
        ? cfg.panelTitle.trim()
        : 'CARDOSO Support Desk',
    panelDescription:
      typeof cfg.panelDescription === 'string' && cfg.panelDescription.trim()
        ? cfg.panelDescription.trim()
        : 'Choose a department below to open a private support channel with our staff team.',
    welcomeMessage:
      typeof cfg.welcomeMessage === 'string' && cfg.welcomeMessage.trim()
        ? cfg.welcomeMessage.trim()
        : 'Welcome {user}! Thank you for opening a **{department}** ticket (`{ticketId}`). Staff will reply shortly.',
    collectFeedback: cfg.collectFeedback !== false,
  };
}

export interface DashboardRouterDeps {
  config: ApiConfig;
  authStore: AuthStore;
  botConfigStore: BotConfigStore;
  featureStore: FileFeatureDataStore;
}

export function createDashboardRouter({
  config,
  authStore,
  botConfigStore,
  featureStore,
}: DashboardRouterDeps): Router {
  const router = Router();
  const requireGuildAccess = createRequireGuildAccessMiddleware(authStore);

  // 1. Multi-server Customer Overview — strictly scoped to the signed-in user's verified guilds
  router.get('/overview', requireAuth, async (req: AuthenticatedRequest, res, next) => {
    try {
      const user = req.authUser!;
      const [publicUser, discordAccount, guildRecord] = await Promise.all([
        authStore.toPublicUser(user),
        authStore.findDiscordAccountByUserId(user.id),
        authStore.getUserGuilds(user.id),
      ]);

      const guilds = guildRecord?.guilds ?? [];
      const summaries: DashboardServerSummary[] = [];

      let enabledBotsTotal = 0;
      let commandsExecutedTotal = 0;
      let moderationActionsTotal = 0;
      let openTicketsTotal = 0;
      let activeWorkflowsTotal = 0;

      for (const guild of guilds) {
        const [modules, presence, usage, modLogs, dbTickets, legacyTickets, workflows] =
          await Promise.all([
            botConfigStore.listGuildModules(guild.guildId),
            botConfigStore.getServerPresence(guild.guildId),
            featureStore.listCommandUsage(guild.guildId, 30),
            featureStore.listModerationLogs(guild.guildId, undefined, 250),
            botConfigStore.listSupportTickets(guild.guildId, 200),
            featureStore.listTickets(guild.guildId, 200),
            featureStore.listWorkflows(guild.guildId),
          ]);

        const tickets = mergeGuildTickets(dbTickets, legacyTickets);
        const enabledBotsCount = modules.filter((m) => m.enabled).length;
        const openTicketsCount = tickets.filter((t) => t.status !== 'CLOSED').length;
        const activeWorkflowsCount = workflows.filter((w) => w.enabled).length;

        enabledBotsTotal += enabledBotsCount;
        commandsExecutedTotal += usage.length;
        moderationActionsTotal += modLogs.length;
        openTicketsTotal += openTicketsCount;
        activeWorkflowsTotal += activeWorkflowsCount;

        summaries.push({
          guildId: guild.guildId,
          name: guild.name,
          iconUrl: guild.iconUrl,
          accessRole: guild.accessRole,
          botPresent: Boolean(presence?.botPresent),
          suspended: Boolean(presence?.suspended),
          suspendedReason: presence?.suspendedReason ?? null,
          inviteUrl: buildDiscordBotInviteUrl(config.discordClientId, guild.guildId),
          enabledBotsCount,
          commandsCount: usage.length,
          moderationCount: modLogs.length,
          openTicketsCount,
        });
      }

      const payload: CustomerDashboardOverviewResponse = {
        user: publicUser,
        discordConnected: Boolean(discordAccount),
        storageEngine: botConfigStore.engine,
        totals: {
          serversCount: summaries.length,
          enabledBotsTotal,
          commandsExecutedTotal,
          moderationActionsTotal,
          openTicketsTotal,
          activeWorkflowsTotal,
        },
        servers: summaries,
        timestamp: new Date().toISOString(),
      };

      res.json(payload);
    } catch (error) {
      next(error);
    }
  });

  // 2. Per-server Privacy-Conscious Analytics (CARDOSO ANALYTICS)
  router.get(
    '/servers/:guildId/analytics',
    requireAuth,
    requireGuildAccess,
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const guild = req.authorizedGuild!;
        const rawDays = Number(req.query.days ?? 7);
        const periodDays = rawDays === 30 ? 30 : 7;

        const [modules, usage, modLogs, dbTickets, legacyTickets, topMembers, workflows] =
          await Promise.all([
            botConfigStore.listGuildModules(guild.guildId),
            featureStore.listCommandUsage(guild.guildId, periodDays),
            featureStore.listModerationLogs(guild.guildId, undefined, 500),
            botConfigStore.listSupportTickets(guild.guildId, 200),
            featureStore.listTickets(guild.guildId, 200),
            featureStore.getLeaderboard(guild.guildId, 10),
            featureStore.listWorkflows(guild.guildId),
          ]);

        const tickets = mergeGuildTickets(dbTickets, legacyTickets);

        const cutoffMs = Date.now() - periodDays * 24 * 60 * 60 * 1000;
        const periodModLogs = modLogs.filter((l) => Date.parse(l.createdAt) >= cutoffMs);

        const byBotMap = new Map<string, number>();
        const dailyMap = new Map<string, number>();

        for (let d = periodDays - 1; d >= 0; d--) {
          const dayStr = new Date(Date.now() - d * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
          dailyMap.set(dayStr, 0);
        }

        for (const rec of usage) {
          byBotMap.set(rec.botId, (byBotMap.get(rec.botId) ?? 0) + 1);
          const day = rec.createdAt.slice(0, 10);
          if (dailyMap.has(day)) {
            dailyMap.set(day, (dailyMap.get(day) ?? 0) + 1);
          }
        }

        const modActionMap = new Map<ModerationLogEntry['action'], number>();
        for (const entry of periodModLogs) {
          modActionMap.set(entry.action, (modActionMap.get(entry.action) ?? 0) + 1);
        }

        const openTickets = tickets.filter((t) => t.status !== 'CLOSED').length;
        const closedTickets = tickets.filter((t) => t.status === 'CLOSED').length;
        const ratings = tickets
          .map((t) => t.feedbackRating)
          .filter((r): r is number => typeof r === 'number');
        const averageTicketRating =
          ratings.length > 0
            ? Number((ratings.reduce((a, b) => a + b, 0) / ratings.length).toFixed(2))
            : null;

        const payload: GuildAnalyticsResponse = {
          guildId: guild.guildId,
          guildName: guild.name,
          periodDays,
          privacyNotice:
            'Privacy-by-Design: aggregates command counts, moderation volume, and XP totals only. Private Discord chat transcripts are never archived.',
          summary: {
            enabledBotsCount: modules.filter((m) => m.enabled).length,
            totalCommands: usage.length,
            totalModerationActions: periodModLogs.length,
            totalTickets: tickets.length,
            openTickets,
            closedTickets,
            averageTicketRating,
            trackedMembers: topMembers.length,
            activeWorkflows: workflows.filter((w) => w.enabled).length,
          },
          commandsByBot: Array.from(byBotMap.entries())
            .map(([botId, count]) => ({ botId, count }))
            .sort((a, b) => b.count - a.count),
          moderationByAction: Array.from(modActionMap.entries())
            .map(([action, count]) => ({ action, count }))
            .sort((a, b) => b.count - a.count),
          dailyCommands: Array.from(dailyMap.entries()).map(([date, count]) => ({ date, count })),
          topMembers,
          timestamp: new Date().toISOString(),
        };

        res.json(payload);
      } catch (error) {
        next(error);
      }
    }
  );

  // 3. Dedicated Per-Server AI Personality & Fallback Settings
  router.put(
    '/servers/:guildId/ai-settings',
    requireAuth,
    requireGuildAccess,
    async (req: AuthenticatedRequest, res, next) => {
      const parsed = aiSettingsSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: 'Invalid AI settings payload',
          details: parsed.error.flatten().fieldErrors,
        });
        return;
      }

      try {
        const guild = req.authorizedGuild!;
        const suspension = await botConfigStore.getServerSuspension(guild.guildId);
        if (suspension.suspended) {
          res.status(403).json({
            error: suspension.reason
              ? `This server is currently suspended by platform administration (${suspension.reason}).`
              : 'This server is currently suspended by platform administration.',
          });
          return;
        }
        const updated = await botConfigStore.upsertGuildModule({
          guildId: guild.guildId,
          guildName: guild.name,
          botId: 'cardoso-ai',
          enabled: parsed.data.enabled,
          config: {
            personality: parsed.data.personality,
            memoryRetentionDays: parsed.data.memoryRetentionDays,
            fallbackToOllama: parsed.data.fallbackToOllama,
          },
          updatedByUserId: req.authUser!.id,
        });

        res.json({
          guildId: guild.guildId,
          module: updated,
        });
      } catch (error) {
        next(error);
      }
    }
  );

  // 4. Filterable Tenant-Isolated Moderation Logs Viewer
  router.get(
    '/servers/:guildId/moderation-logs',
    requireAuth,
    requireGuildAccess,
    async (req: AuthenticatedRequest, res, next) => {
      const actionRaw =
        typeof req.query.action === 'string' ? req.query.action.toUpperCase() : 'ALL';
      const parsedFilter = moderationActionFilterSchema.safeParse(actionRaw);
      if (!parsedFilter.success) {
        res.status(400).json({ error: 'Invalid moderation action filter.' });
        return;
      }

      try {
        const guild = req.authorizedGuild!;
        const allLogs = await featureStore.listModerationLogs(guild.guildId, undefined, 100);
        const filtered =
          parsedFilter.data === 'ALL'
            ? allLogs
            : allLogs.filter((entry) => entry.action === parsedFilter.data);

        res.json({
          guildId: guild.guildId,
          total: filtered.length,
          logs: filtered,
        });
      } catch (error) {
        next(error);
      }
    }
  );

  // 5. Controlled Data Retention & Deletion — Purge Server Moderation Logs
  router.delete(
    '/servers/:guildId/moderation-logs',
    requireAuth,
    requireGuildAccess,
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const guild = req.authorizedGuild!;
        const deletedCount = await featureStore.purgeModerationLogs(guild.guildId);
        res.json({
          guildId: guild.guildId,
          deletedCount,
          message: `Deleted ${deletedCount} moderation log record(s) for ${guild.name}.`,
        });
      } catch (error) {
        next(error);
      }
    }
  );

  // 6. Modern Music & Qur'an Studio Catalog (114 Surahs, 8 Sheikhs, 24/7 Radios)
  router.get('/music/catalog', requireAuth, (_req, res) => {
    res.json({
      reciters: Object.values(QURAN_RECITERS),
      quranRadios: Object.values(QURAN_LIVE_RADIOS),
      musicRadios: Object.entries(RADIO_PRESETS).map(([key, info]) => ({ key, ...info })),
      surahs: QURAN_SURAHS,
    });
  });

  // 7. Live Legal Multi-Source Music Search (Audius + Radio Browser + Archive)
  router.get('/music/search', requireAuth, async (req, res, next) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (q.length < 2 || q.length > 100) {
      res.status(400).json({ error: 'Search query must be between 2 and 100 characters.' });
      return;
    }
    try {
      const results = await searchAuthorizedMusic(q, 6);
      res.json({ query: q, results });
    } catch (error) {
      next(error);
    }
  });

  // 8. Save per-server CARDOSO MUSIC + CARDOSO QURAN Studio Settings (Tenant-Isolated)
  router.put(
    '/servers/:guildId/media-settings',
    requireAuth,
    requireGuildAccess,
    async (req: AuthenticatedRequest, res, next) => {
      const parsed = mediaSettingsSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: 'Invalid Music or Qur’an settings.',
          details: parsed.error.flatten().fieldErrors,
        });
        return;
      }

      try {
        const guild = req.authorizedGuild!;
        const suspension = await botConfigStore.getServerSuspension(guild.guildId);
        if (suspension.suspended) {
          res.status(403).json({
            error: suspension.reason
              ? `This server is currently suspended by platform administration (${suspension.reason}).`
              : 'This server is currently suspended by platform administration.',
          });
          return;
        }
        const [musicMod, quranMod] = await Promise.all([
          botConfigStore.upsertGuildModule({
            guildId: guild.guildId,
            guildName: guild.name,
            botId: 'cardoso-music',
            enabled: parsed.data.music.enabled,
            config: {
              defaultVolume: parsed.data.music.defaultVolume,
              defaultLoopMode: parsed.data.music.defaultLoopMode,
              defaultRadioStation: parsed.data.music.defaultRadioStation,
            },
            updatedByUserId: req.authUser!.id,
          }),
          botConfigStore.upsertGuildModule({
            guildId: guild.guildId,
            guildName: guild.name,
            botId: 'cardoso-quran',
            enabled: parsed.data.quran.enabled,
            config: {
              defaultReciter: parsed.data.quran.defaultReciter,
              defaultRadioStation: parsed.data.quran.defaultRadioStation,
              defaultVolume: parsed.data.quran.defaultVolume,
              autoNextSurah: parsed.data.quran.autoNextSurah,
            },
            updatedByUserId: req.authUser!.id,
          }),
        ]);

        res.json({
          guildId: guild.guildId,
          music: musicMod,
          quran: quranMod,
        });
      } catch (error) {
        next(error);
      }
    }
  );

  // 9. Modern CARDOSO TICKETS Studio Overview (Live PostgreSQL Tickets + Stats + Settings)
  router.get(
    '/servers/:guildId/tickets',
    requireAuth,
    requireGuildAccess,
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const guild = req.authorizedGuild!;
        const [ticketMod, dbTickets, legacyTickets] = await Promise.all([
          botConfigStore.getGuildModule(guild.guildId, 'cardoso-tickets'),
          botConfigStore.listSupportTickets(guild.guildId, 100),
          featureStore.listTickets(guild.guildId, 100),
        ]);

        const tickets = mergeGuildTickets(dbTickets, legacyTickets);
        const ratings = tickets
          .map((t) => t.feedbackRating)
          .filter((r): r is number => typeof r === 'number');
        const averageRating =
          ratings.length > 0
            ? Number((ratings.reduce((a, b) => a + b, 0) / ratings.length).toFixed(2))
            : null;

        const payload: GuildTicketsOverviewResponse = {
          guildId: guild.guildId,
          guildName: guild.name,
          storageEngine: botConfigStore.engine,
          settings: toTicketSettingsInput(ticketMod),
          stats: {
            total: tickets.length,
            open: tickets.filter((t) => t.status === 'OPEN').length,
            claimed: tickets.filter((t) => t.status === 'CLAIMED').length,
            closed: tickets.filter((t) => t.status === 'CLOSED').length,
            averageRating,
          },
          tickets,
          timestamp: new Date().toISOString(),
        };

        res.json(payload);
      } catch (error) {
        next(error);
      }
    }
  );

  // 10. Save CARDOSO TICKETS Studio Configuration (Synced via PostgreSQL)
  router.put(
    '/servers/:guildId/ticket-settings',
    requireAuth,
    requireGuildAccess,
    async (req: AuthenticatedRequest, res, next) => {
      const parsed = ticketSettingsSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: 'Invalid ticket system settings.',
          details: parsed.error.flatten().fieldErrors,
        });
        return;
      }

      try {
        const guild = req.authorizedGuild!;
        const suspension = await botConfigStore.getServerSuspension(guild.guildId);
        if (suspension.suspended) {
          res.status(403).json({
            error: suspension.reason
              ? `This server is currently suspended by platform administration (${suspension.reason}).`
              : 'This server is currently suspended by platform administration.',
          });
          return;
        }

        const updated = await botConfigStore.upsertGuildModule({
          guildId: guild.guildId,
          guildName: guild.name,
          botId: 'cardoso-tickets',
          enabled: parsed.data.enabled,
          config: {
            departments: parsed.data.departments,
            categoryId: parsed.data.categoryId,
            staffRoleId: parsed.data.staffRoleId,
            logChannelId: parsed.data.logChannelId,
            maxOpenPerUser: parsed.data.maxOpenPerUser,
            panelTitle: parsed.data.panelTitle,
            panelDescription: parsed.data.panelDescription,
            welcomeMessage: parsed.data.welcomeMessage,
            collectFeedback: parsed.data.collectFeedback,
          },
          updatedByUserId: req.authUser!.id,
        });

        res.json({
          guildId: guild.guildId,
          module: updated,
          settings: toTicketSettingsInput(updated),
          message: 'CARDOSO TICKETS Studio settings saved and synced live.',
        });
      } catch (error) {
        next(error);
      }
    }
  );

  // 11. Close, Reopen, or Reprioritize a Support Ticket directly from Web Dashboard
  router.patch(
    '/servers/:guildId/tickets/:ticketId',
    requireAuth,
    requireGuildAccess,
    async (req: AuthenticatedRequest, res, next) => {
      const rawTicketId = req.params.ticketId;
      const ticketId = typeof rawTicketId === 'string' ? rawTicketId.trim() : '';
      const parsed = patchTicketSchema.safeParse(req.body);
      if (!ticketId || !parsed.success) {
        res.status(400).json({
          error: 'Valid ticketId and action (close, reopen, priority) are required.',
        });
        return;
      }

      try {
        const guild = req.authorizedGuild!;
        const suspension = await botConfigStore.getServerSuspension(guild.guildId);
        if (suspension.suspended) {
          res.status(403).json({
            error: suspension.reason
              ? `This server is currently suspended by platform administration (${suspension.reason}).`
              : 'This server is currently suspended by platform administration.',
          });
          return;
        }

        let updated: TicketRecordSummary | null = null;
        if (parsed.data.action === 'close') {
          updated = await botConfigStore.closeSupportTicket({
            guildId: guild.guildId,
            ticketId,
            reason: parsed.data.reason ?? 'Closed from Web Dashboard',
          });
          if (!updated) {
            updated = await featureStore.closeTicket(guild.guildId, ticketId);
          }
        } else if (parsed.data.action === 'reopen') {
          updated = await botConfigStore.reopenSupportTicket(guild.guildId, ticketId);
        } else if (parsed.data.action === 'priority') {
          updated = await botConfigStore.updateSupportTicketPriority({
            guildId: guild.guildId,
            ticketId,
            priority: parsed.data.priority ?? 'NORMAL',
          });
        }

        if (!updated) {
          res.status(404).json({ error: `Ticket ${ticketId} was not found in this server.` });
          return;
        }

        res.json({
          guildId: guild.guildId,
          ticket: updated,
          message: `Ticket ${updated.id} updated (${updated.status}).`,
        });
      } catch (error) {
        next(error);
      }
    }
  );

  return router;
}
