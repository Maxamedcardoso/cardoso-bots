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
        inquiries,
      ] = await Promise.all([
        authStore.listAllUsers(),
        authStore.countActiveSessions(),
        authStore.listAllConnectedGuilds(),
        botConfigStore.listAllServerPresences(),
        botConfigStore.listAllEnabledModules(),
        featureStore.getGlobalAnalyticsSnapshot(30),
        loadSupportInquiries(100),
      ]);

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
          enabledBotsTotal: enabledModules.length,
          commands30dTotal: globalStats.commandsTotal,
          moderationActionsTotal: globalStats.moderationTotal,
          openTicketsTotal: globalStats.openTicketsTotal,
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
      const [connectedGuildRows, presences, enabledModules, globalStats] = await Promise.all([
        authStore.listAllConnectedGuilds(),
        botConfigStore.listAllServerPresences(),
        botConfigStore.listAllEnabledModules(),
        featureStore.getGlobalAnalyticsSnapshot(30),
      ]);

      const presenceMap = new Map(presences.map((p) => [p.guildId, p]));
      const guildNameMap = new Map<string, string>();
      for (const row of connectedGuildRows) {
        guildNameMap.set(row.guild.guildId, row.guild.name);
      }
      for (const p of presences) {
        guildNameMap.set(p.guildId, p.name);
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
            botPresent: presence?.botPresent ?? false,
            memberCount: presence?.memberCount ?? null,
            enabledBotsCount: enabledBotIds.length,
            enabledBotIds,
            commands30d: stats?.commands ?? 0,
            moderationActions: stats?.moderation ?? 0,
            openTickets: stats?.openTickets ?? 0,
            updatedAt: presence?.updatedAt ?? latestUpdateByGuild.get(guildId) ?? null,
          };
        }
      );

      servers.sort((a, b) => b.enabledBotsCount - a.enabledBotsCount || a.name.localeCompare(b.name));

      res.json({
        servers,
        total: servers.length,
        timestamp: new Date().toISOString(),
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
