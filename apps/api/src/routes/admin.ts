import { Router } from 'express';
import type { CentralAiEngine } from '@cardoso/ai';
import {
  type BackgroundJobScheduler,
  type BotConfigStore,
  type FileFeatureDataStore,
  PrismaBotConfigStore,
} from '@cardoso/database';
import {
  CARDOSO_BOTS,
  type AdminEventSeverity,
  type AdminLogsResponse,
  type AdminOverviewResponse,
  type AdminServerSummary,
  type AdminSystemDiagnosticsResponse,
  type AdminUserSummary,
} from '@cardoso/shared';
import { probeVoiceToolchain } from '@cardoso/voice';
import { z } from 'zod';
import {
  requireAuth,
  requireRole,
  type AuthenticatedRequest,
} from '../auth/middleware.js';
import type { AuthStore } from '../auth/store.js';
import { isDiscordOAuthConfigured, type ApiConfig } from '../config.js';
import { listSupportInquiries } from '../storage/inquiryStore.js';

const updateRoleSchema = z.object({
  role: z.enum(['USER', 'ADMIN']),
});

const updateServerStatusSchema = z.object({
  suspended: z.boolean(),
  reason: z.string().trim().max(240).optional().nullable(),
});

const updateServerBotSchema = z.object({
  enabled: z.boolean(),
});

export interface AdminRouterDeps {
  config: ApiConfig;
  authStore: AuthStore;
  botConfigStore: BotConfigStore;
  featureStore: FileFeatureDataStore;
  aiEngine: CentralAiEngine;
  jobScheduler: BackgroundJobScheduler;
}

/**
 * Phase 7 Administrator Control Center API.
 * Every endpoint is strictly gated by `requireAuth` + `requireRole('ADMIN')`.
 * Standard customer (`USER`) accounts always receive `403 Forbidden`.
 */
export function createAdminRouter({
  config,
  authStore,
  botConfigStore,
  featureStore,
  aiEngine,
  jobScheduler,
}: AdminRouterDeps): Router {
  const router = Router();

  // Enforce strict RBAC on ALL admin endpoints
  router.use(requireAuth, requireRole('ADMIN'));

  const loadSupportInquiries = async (limit = 50) => {
    if (botConfigStore instanceof PrismaBotConfigStore) {
      return botConfigStore.listSupportInquiries(limit);
    }
    return listSupportInquiries(config.supportDataDir, limit);
  };

  // 1. Platform-wide Admin Overview & 10-Bot Adoption Matrix
  router.get('/overview', async (_req, res, next) => {
    try {
      const [
        users,
        activeSessionsCount,
        connectedGuildRows,
        presences,
        enabledModules,
        globalStats,
        dbOpenTicketCounts,
        inquiries,
      ] = await Promise.all([
        authStore.listAllUsers(),
        authStore.countActiveSessions(),
        authStore.listAllConnectedGuilds(),
        botConfigStore.listAllServerPresences(),
        botConfigStore.listAllEnabledModules(),
        featureStore.getGlobalAnalyticsSnapshot(30),
        botConfigStore.listAllOpenSupportTicketCounts(),
        loadSupportInquiries(100),
      ]);

      let openTicketsCombined = globalStats.openTicketsTotal;
      for (const count of dbOpenTicketCounts.values()) {
        openTicketsCombined += count;
      }

      const uniqueGuildIds = new Set<string>();
      for (const row of connectedGuildRows) uniqueGuildIds.add(row.guild.guildId);
      for (const srv of presences) uniqueGuildIds.add(srv.guildId);
      for (const mod of enabledModules) uniqueGuildIds.add(mod.guildId);

      const botCounts = new Map<string, Set<string>>();
      for (const mod of enabledModules) {
        let guilds = botCounts.get(mod.botId);
        if (!guilds) {
          guilds = new Set();
          botCounts.set(mod.botId, guilds);
        }
        guilds.add(mod.guildId);
      }

      const payload: AdminOverviewResponse = {
        phase: 8,
        storageEngine: botConfigStore.engine,
        totals: {
          usersCount: users.length,
          adminUsersCount: users.filter((u) => u.role === 'ADMIN').length,
          activeSessionsCount,
          serversCount: uniqueGuildIds.size,
          botPresentServersCount: presences.filter((p) => p.botPresent).length,
          suspendedServersCount: presences.filter((p) => p.suspended).length,
          enabledBotsTotal: enabledModules.length,
          commands30dTotal: globalStats.commandsTotal,
          moderationActionsTotal: globalStats.moderationTotal,
          openTicketsTotal: openTicketsCombined,
          supportInquiriesCount: inquiries.length,
          securityEventsCount: globalStats.securityEventsTotal,
        },
        botAdoption: CARDOSO_BOTS.map((bot) => ({
          botId: bot.id,
          name: bot.name,
          categoryLabel: bot.categoryLabel,
          enabledServersCount: botCounts.get(bot.id)?.size ?? 0,
        })),
        timestamp: new Date().toISOString(),
      };

      res.json(payload);
    } catch (error) {
      next(error);
    }
  });

  // 2. List all platform users (strictly excluding password hashes & OAuth tokens)
  router.get('/users', async (_req, res, next) => {
    try {
      const users = await authStore.listAllUsers();
      const summaries: AdminUserSummary[] = await Promise.all(
        users.map(async (u) => {
          const [discord, guildsRecord, sessionsCount] = await Promise.all([
            authStore.findDiscordAccountByUserId(u.id),
            authStore.getUserGuilds(u.id),
            authStore.countActiveSessions(u.id),
          ]);
          return {
            id: u.id,
            email: u.email,
            displayName: u.displayName,
            role: u.role,
            discordConnected: Boolean(discord),
            discordUsername: discord ? discord.globalName || discord.username : null,
            connectedServersCount: guildsRecord?.guilds.length ?? 0,
            activeSessionsCount: sessionsCount,
            createdAt: u.createdAt,
            lastLoginAt: u.lastLoginAt,
          };
        })
      );

      res.json({
        users: summaries,
        total: summaries.length,
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      next(error);
    }
  });

  // 3. Promote or demote a user role (prevents removing the last ADMIN account)
  router.patch('/users/:userId/role', async (req: AuthenticatedRequest, res, next) => {
    const rawUserId = req.params.userId;
    const targetUserId = typeof rawUserId === 'string' ? rawUserId.trim() : '';
    const parsed = updateRoleSchema.safeParse(req.body);
    if (!targetUserId || !parsed.success) {
      res.status(400).json({
        error: 'Valid userId and role (USER or ADMIN) are required.',
      });
      return;
    }

    try {
      const target = await authStore.findUserById(targetUserId);
      if (!target) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }

      if (target.role === 'ADMIN' && parsed.data.role === 'USER') {
        const allUsers = await authStore.listAllUsers();
        const adminCount = allUsers.filter((u) => u.role === 'ADMIN').length;
        if (adminCount <= 1) {
          res.status(400).json({
            error: 'Cannot demote the last remaining ADMIN account on the platform.',
          });
          return;
        }
      }

      const updated = await authStore.updateUserRole(targetUserId, parsed.data.role);
      if (!updated) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }

      await featureStore.recordAuditEvent({
        severity: 'security',
        category: 'rbac',
        action: 'USER_ROLE_UPDATED',
        actorUserId: req.authUser!.id,
        targetId: targetUserId,
        message: `Admin ${req.authUser!.email} changed role of ${updated.email} from ${target.role} to ${updated.role}.`,
      });

      res.json({
        user: await authStore.toPublicUser(updated),
        message: `Role updated to ${updated.role} for ${updated.email}.`,
      });
    } catch (error) {
      next(error);
    }
  });

  // 4. Force-revoke all active sessions for a target user
  router.delete('/users/:userId/sessions', async (req: AuthenticatedRequest, res, next) => {
    const rawUserId = req.params.userId;
    const targetUserId = typeof rawUserId === 'string' ? rawUserId.trim() : '';
    if (!targetUserId) {
      res.status(400).json({ error: 'User ID is required.' });
      return;
    }

    try {
      const target = await authStore.findUserById(targetUserId);
      if (!target) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }

      const priorSessions = await authStore.countActiveSessions(targetUserId);
      await authStore.deleteAllSessionsForUser(targetUserId);

      await featureStore.recordAuditEvent({
        severity: 'security',
        category: 'auth',
        action: 'ADMIN_REVOKED_USER_SESSIONS',
        actorUserId: req.authUser!.id,
        targetId: targetUserId,
        message: `Admin ${req.authUser!.email} revoked ${priorSessions} active session(s) for ${target.email}.`,
      });

      res.json({
        revokedCount: priorSessions,
        userId: targetUserId,
        message: `Revoked ${priorSessions} active session(s) for ${target.email}.`,
      });
    } catch (error) {
      next(error);
    }
  });

  // 5. Platform-wide Discord Server & 10-Bot Fleet Monitoring
  router.get('/servers', async (_req, res, next) => {
    try {
      const [connectedGuildRows, presences, enabledModules, globalStats, dbOpenTicketCounts] =
        await Promise.all([
          authStore.listAllConnectedGuilds(),
          botConfigStore.listAllServerPresences(),
          botConfigStore.listAllEnabledModules(),
          featureStore.getGlobalAnalyticsSnapshot(30),
          botConfigStore.listAllOpenSupportTicketCounts(),
        ]);

      const presenceMap = new Map(presences.map((p) => [p.guildId, p]));
      const guildNameMap = new Map<string, string>();
      const guildIconMap = new Map<string, string | null>();
      for (const row of connectedGuildRows) {
        guildNameMap.set(row.guild.guildId, row.guild.name);
        if (row.guild.iconUrl) {
          guildIconMap.set(row.guild.guildId, row.guild.iconUrl);
        }
      }
      for (const p of presences) {
        guildNameMap.set(p.guildId, p.name);
        if (p.iconUrl) {
          guildIconMap.set(p.guildId, p.iconUrl);
        }
      }

      const enabledByGuild = new Map<string, string[]>();
      const latestUpdateByGuild = new Map<string, string>();
      for (const mod of enabledModules) {
        const list = enabledByGuild.get(mod.guildId) ?? [];
        if (!list.includes(mod.botId)) list.push(mod.botId);
        enabledByGuild.set(mod.guildId, list);
        const prev = latestUpdateByGuild.get(mod.guildId);
        if (!prev || mod.updatedAt > prev) {
          latestUpdateByGuild.set(mod.guildId, mod.updatedAt);
        }
        if (!guildNameMap.has(mod.guildId)) {
          guildNameMap.set(mod.guildId, `Discord Server ${mod.guildId}`);
        }
      }

      const servers: AdminServerSummary[] = Array.from(guildNameMap.entries()).map(
        ([guildId, name]) => {
          const presence = presenceMap.get(guildId);
          const enabledBotIds = enabledByGuild.get(guildId) ?? [];
          const stats = globalStats.byGuild.get(guildId);
          return {
            guildId,
            name,
            iconUrl: presence?.iconUrl ?? guildIconMap.get(guildId) ?? null,
            ownerDiscordId: presence?.ownerDiscordId ?? null,
            ownerUsername: presence?.ownerUsername ?? null,
            joinedAt: presence?.joinedAt ?? null,
            botPresent: presence?.botPresent ?? false,
            suspended: Boolean(presence?.suspended),
            suspendedReason: presence?.suspendedReason ?? null,
            suspendedAt: presence?.suspendedAt ?? null,
            suspendedBy: presence?.suspendedBy ?? null,
            memberCount: presence?.memberCount ?? null,
            enabledBotsCount: enabledBotIds.length,
            totalBotsCount: CARDOSO_BOTS.length,
            enabledBotIds,
            commands30d: stats?.commands ?? 0,
            moderationActions: stats?.moderation ?? 0,
            openTickets: (stats?.openTickets ?? 0) + (dbOpenTicketCounts.get(guildId) ?? 0),
            updatedAt: presence?.updatedAt ?? latestUpdateByGuild.get(guildId) ?? null,
          };
        }
      );

      servers.sort(
        (a, b) =>
          Number(b.botPresent) - Number(a.botPresent) ||
          b.enabledBotsCount - a.enabledBotsCount ||
          a.name.localeCompare(b.name)
      );

      res.json({
        servers,
        total: servers.length,
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      next(error);
    }
  });

  // 5b. Suspend or Re-open (Re-enable) a Discord server across both Bot Engine & Customer Web API
  router.patch('/servers/:guildId/status', async (req: AuthenticatedRequest, res, next) => {
    const rawGuildId = req.params.guildId;
    const guildId = typeof rawGuildId === 'string' ? rawGuildId.trim() : '';
    const parsed = updateServerStatusSchema.safeParse(req.body);
    if (!guildId || !parsed.success) {
      res.status(400).json({
        error: 'Valid guildId and suspended (boolean) are required.',
      });
      return;
    }

    try {
      const existing = await botConfigStore.getServerPresence(guildId);
      const cleanReason = parsed.data.reason?.trim() || null;
      const updated = await botConfigStore.setServerSuspended({
        guildId,
        guildName: existing?.name,
        suspended: parsed.data.suspended,
        reason: parsed.data.suspended ? cleanReason : null,
        actorUserId: req.authUser!.id,
      });

      const serverLabel = updated.name || guildId;
      await featureStore.recordAuditEvent({
        severity: 'security',
        category: 'bot',
        action: parsed.data.suspended ? 'ADMIN_SUSPENDED_SERVER' : 'ADMIN_REINSTATED_SERVER',
        actorUserId: req.authUser!.id,
        targetId: guildId,
        message: parsed.data.suspended
          ? `Admin ${req.authUser!.email} suspended server "${serverLabel}" (${guildId})${
              cleanReason ? ` — Reason: ${cleanReason}` : ''
            }.`
          : `Admin ${req.authUser!.email} re-enabled server "${serverLabel}" (${guildId}).`,
      });

      res.json({
        server: updated,
        message: parsed.data.suspended
          ? `Server "${serverLabel}" has been suspended. Bot commands and customer dashboard edits are now blocked.`
          : `Server "${serverLabel}" has been re-opened. CARDOSO BOTS access is restored.`,
      });
    } catch (error) {
      next(error);
    }
  });

  // 5c. Inspect all 11 modular bots for any server (Admin fleet control)
  router.get('/servers/:guildId/bots', async (req, res, next) => {
    const rawGuildId = req.params.guildId;
    const guildId = typeof rawGuildId === 'string' ? rawGuildId.trim() : '';
    if (!guildId) {
      res.status(400).json({ error: 'Valid guildId is required.' });
      return;
    }

    try {
      const [modules, presence] = await Promise.all([
        botConfigStore.listGuildModules(guildId),
        botConfigStore.getServerPresence(guildId),
      ]);

      res.json({
        guildId,
        presence,
        modules,
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      next(error);
    }
  });

  // 5d. Admin toggle a single modular bot ON/OFF for any server
  router.patch('/servers/:guildId/bots/:botId', async (req: AuthenticatedRequest, res, next) => {
    const rawGuildId = req.params.guildId;
    const rawBotId = req.params.botId;
    const guildId = typeof rawGuildId === 'string' ? rawGuildId.trim() : '';
    const botId = typeof rawBotId === 'string' ? rawBotId.trim().toLowerCase() : '';
    const parsed = updateServerBotSchema.safeParse(req.body);
    if (!guildId || !botId || !parsed.success) {
      res.status(400).json({ error: 'Valid guildId, botId, and enabled (boolean) are required.' });
      return;
    }

    try {
      const presence = await botConfigStore.getServerPresence(guildId);
      const updated = await botConfigStore.upsertGuildModule({
        guildId,
        guildName: presence?.name,
        botId,
        enabled: parsed.data.enabled,
        updatedByUserId: req.authUser!.id,
      });

      await featureStore.recordAuditEvent({
        severity: 'security',
        category: 'bot',
        action: 'ADMIN_TOGGLED_SERVER_BOT',
        actorUserId: req.authUser!.id,
        targetId: `${guildId}:${botId}`,
        message: `Admin ${req.authUser!.email} ${parsed.data.enabled ? 'enabled' : 'disabled'} ${
          updated.bot.name
        } on server "${presence?.name ?? guildId}" (${guildId}).`,
      });

      res.json({
        guildId,
        module: updated,
        message: `${updated.bot.name} ${parsed.data.enabled ? 'enabled' : 'disabled'} for ${
          presence?.name ?? guildId
        }.`,
      });
    } catch (error) {
      if (error instanceof Error && error.message.startsWith('Unknown bot module')) {
        res.status(404).json({ error: error.message });
        return;
      }
      next(error);
    }
  });

  // 5e. Admin bulk Enable All or Disable All modular bots for a server
  router.post('/servers/:guildId/bots/bulk', async (req: AuthenticatedRequest, res, next) => {
    const rawGuildId = req.params.guildId;
    const guildId = typeof rawGuildId === 'string' ? rawGuildId.trim() : '';
    const parsed = updateServerBotSchema.safeParse(req.body);
    if (!guildId || !parsed.success) {
      res.status(400).json({ error: 'Valid guildId and enabled (boolean) are required.' });
      return;
    }

    try {
      const presence = await botConfigStore.getServerPresence(guildId);
      const updatedModules = [];
      for (const bot of CARDOSO_BOTS) {
        const mod = await botConfigStore.upsertGuildModule({
          guildId,
          guildName: presence?.name,
          botId: bot.id,
          enabled: parsed.data.enabled,
          updatedByUserId: req.authUser!.id,
        });
        updatedModules.push(mod);
      }

      await featureStore.recordAuditEvent({
        severity: 'security',
        category: 'bot',
        action: 'ADMIN_BULK_TOGGLED_SERVER_BOTS',
        actorUserId: req.authUser!.id,
        targetId: guildId,
        message: `Admin ${req.authUser!.email} ${
          parsed.data.enabled ? 'enabled ALL' : 'disabled ALL'
        } ${CARDOSO_BOTS.length} bot modules on server "${presence?.name ?? guildId}" (${guildId}).`,
      });

      res.json({
        guildId,
        enabled: parsed.data.enabled,
        updatedCount: updatedModules.length,
        modules: updatedModules,
        message: `${parsed.data.enabled ? 'Enabled' : 'Disabled'} all ${
          updatedModules.length
        } CARDOSO bots on ${presence?.name ?? guildId}.`,
      });
    } catch (error) {
      next(error);
    }
  });

  // 5f. Force-remove (leave) a Discord server via Discord REST API
  router.post('/servers/:guildId/leave', async (req: AuthenticatedRequest, res, next) => {
    const rawGuildId = req.params.guildId;
    const guildId = typeof rawGuildId === 'string' ? rawGuildId.trim() : '';
    if (!/^\d{5,25}$/.test(guildId)) {
      res.status(400).json({ error: 'Valid numeric Discord guildId is required.' });
      return;
    }

    const botToken = process.env.DISCORD_BOT_TOKEN?.trim() ?? '';
    if (!botToken) {
      res.status(503).json({
        error:
          'DISCORD_BOT_TOKEN is not configured on this API service. Use "Suspend Server" to block CARDOSO immediately via the shared database, or set DISCORD_BOT_TOKEN on the API host to enable remote server removal.',
      });
      return;
    }

    try {
      const existing = await botConfigStore.getServerPresence(guildId);
      const discordRes = await fetch(
        `https://discord.com/api/v10/users/@me/guilds/${encodeURIComponent(guildId)}`,
        {
          method: 'DELETE',
          headers: {
            Authorization: `Bot ${botToken}`,
          },
          signal: AbortSignal.timeout(10_000),
        }
      );

      if (!discordRes.ok && discordRes.status !== 204 && discordRes.status !== 404) {
        res.status(502).json({
          error: `Discord API returned HTTP ${discordRes.status} while attempting to leave server ${guildId}.`,
        });
        return;
      }

      const serverName = existing?.name ?? `Discord Server ${guildId}`;
      await botConfigStore.upsertServerPresence({
        guildId,
        name: serverName,
        botPresent: false,
      });

      await featureStore.recordAuditEvent({
        severity: 'security',
        category: 'bot',
        action: 'ADMIN_REMOVED_BOT_FROM_SERVER',
        actorUserId: req.authUser!.id,
        targetId: guildId,
        message: `Admin ${req.authUser!.email} forced CARDOSO BOTS to leave server "${serverName}" (${guildId}).`,
      });

      res.json({
        guildId,
        botPresent: false,
        message: `CARDOSO BOTS has left server "${serverName}" (${guildId}).`,
      });
    } catch (error) {
      next(error);
    }
  });

  // 6. Real-time System Health, AI Providers, Voice Toolchain, RAM & Background Jobs
  router.get('/system', async (_req, res, next) => {
    try {
      const [aiStatus, voiceStatus] = await Promise.all([
        aiEngine.getStatus(),
        probeVoiceToolchain(),
      ]);
      const mem = process.memoryUsage();
      const toMb = (bytes: number) => Math.round((bytes / (1024 * 1024)) * 10) / 10;

      const payload: AdminSystemDiagnosticsResponse = {
        phase: 8,
        storageEngine: botConfigStore.engine,
        nodeVersion: process.version,
        platform: process.platform,
        uptimeSeconds: Math.round(process.uptime()),
        memoryMb: {
          rss: toMb(mem.rss),
          heapUsed: toMb(mem.heapUsed),
          heapTotal: toMb(mem.heapTotal),
        },
        databaseUrlConfigured: Boolean(config.databaseUrl),
        discordBotTokenConfigured: config.discordBotTokenConfigured,
        discordOAuthConfigured: isDiscordOAuthConfigured(config),
        adminEmailsConfiguredCount: config.adminEmails.length,
        aiStatus,
        voiceStatus,
        jobs: jobScheduler.getStatuses(),
        timestamp: new Date().toISOString(),
      };

      res.json(payload);
    } catch (error) {
      next(error);
    }
  });

  // 7. Redacted Security/Error Audit Logs & Customer Support Inquiries Inbox
  router.get('/logs', async (req, res, next) => {
    try {
      const rawSeverity = typeof req.query.severity === 'string' ? req.query.severity.trim() : 'all';
      const severity: AdminEventSeverity | 'all' =
        rawSeverity === 'info' ||
        rawSeverity === 'warn' ||
        rawSeverity === 'error' ||
        rawSeverity === 'security'
          ? rawSeverity
          : 'all';

      const [auditEvents, supportInquiries] = await Promise.all([
        featureStore.listAuditEvents(100, severity),
        loadSupportInquiries(50),
      ]);

      const payload: AdminLogsResponse = {
        auditEvents,
        supportInquiries,
        timestamp: new Date().toISOString(),
      };

      res.json(payload);
    } catch (error) {
      next(error);
    }
  });

  return router;
}
