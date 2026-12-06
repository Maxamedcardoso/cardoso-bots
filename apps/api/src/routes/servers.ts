import { Router } from 'express';
import {
  buildDiscordBotInviteUrl,
  type BotConfigStore,
  type FileFeatureDataStore,
} from '@cardoso/database';
import type {
  ConnectedServersResponse,
  GuildActivityOverviewResponse,
  GuildBotConfigsResponse,
} from '@cardoso/shared';
import { z } from 'zod';
import { decryptSecret, encryptSecret } from '../auth/crypto.js';
import type { DiscordOAuthClient } from '../auth/discordClient.js';
import {
  createRequireGuildAccessMiddleware,
  requireAuth,
  type AuthenticatedRequest,
} from '../auth/middleware.js';
import { filterManageableGuilds } from '../auth/permissions.js';
import type { AuthStore } from '../auth/store.js';
import { isDiscordOAuthConfigured, type ApiConfig } from '../config.js';

const updateBotConfigSchema = z.object({
  enabled: z.boolean(),
  config: z
    .record(z.union([z.string().max(8000), z.number().finite(), z.boolean()]))
    .optional(),
});

export interface ServersRouterDeps {
  config: ApiConfig;
  store: AuthStore;
  botConfigStore: BotConfigStore;
  featureStore: FileFeatureDataStore;
  discordClient: DiscordOAuthClient;
}

export function createServersRouter({
  config,
  store,
  botConfigStore,
  featureStore,
  discordClient,
}: ServersRouterDeps): Router {
  const router = Router();
  const requireGuildAccess = createRequireGuildAccessMiddleware(store);

  // List verified manageable Discord servers belonging strictly to the signed-in user
  router.get('/', requireAuth, async (req: AuthenticatedRequest, res, next) => {
    try {
      const userId = req.authUser!.id;
      const discordAccount = await store.findDiscordAccountByUserId(userId);
      if (!discordAccount) {
        const emptyPayload: ConnectedServersResponse = {
          discordConnected: false,
          guilds: [],
          syncedAt: null,
        };
        res.json(emptyPayload);
        return;
      }

      const stored = await store.getUserGuilds(userId);
      const payload: ConnectedServersResponse = {
        discordConnected: true,
        guilds: stored?.guilds ?? [],
        syncedAt: stored?.syncedAt ?? discordAccount.lastSyncedAt,
      };
      res.json(payload);
    } catch (error) {
      next(error);
    }
  });

  // Live refresh connected servers from Discord REST API (auto-refreshes expired OAuth token)
  router.post('/sync', requireAuth, async (req: AuthenticatedRequest, res, next) => {
    try {
      const userId = req.authUser!.id;
      const discordAccount = await store.findDiscordAccountByUserId(userId);

      if (!discordAccount) {
        res.status(400).json({
          error: 'No Discord account is linked to your profile yet.',
        });
        return;
      }

      let accessToken = decryptSecret(discordAccount.accessTokenEnc, config.sessionSecret);

      const expiresMs = Date.parse(discordAccount.tokenExpiresAt);
      const isExpiringSoon = !Number.isFinite(expiresMs) || expiresMs <= Date.now() + 60_000;

      if (isExpiringSoon && discordAccount.refreshTokenEnc && isDiscordOAuthConfigured(config)) {
        const refreshToken = decryptSecret(discordAccount.refreshTokenEnc, config.sessionSecret);
        const refreshed = await discordClient.refreshToken(
          {
            clientId: config.discordClientId,
            clientSecret: config.discordClientSecret,
            redirectUri: config.discordRedirectUri,
          },
          refreshToken
        );

        accessToken = refreshed.access_token;
        const nextExpiresAt = new Date(
          Date.now() + Math.max(60, refreshed.expires_in) * 1000
        ).toISOString();

        await store.upsertDiscordAccount({
          ...discordAccount,
          accessTokenEnc: encryptSecret(refreshed.access_token, config.sessionSecret),
          refreshTokenEnc: refreshed.refresh_token
            ? encryptSecret(refreshed.refresh_token, config.sessionSecret)
            : discordAccount.refreshTokenEnc,
          tokenExpiresAt: nextExpiresAt,
        });
      }

      const rawGuilds = await discordClient.fetchCurrentUserGuilds(accessToken);
      const syncedAt = new Date().toISOString();
      const manageableGuilds = filterManageableGuilds(rawGuilds, syncedAt);
      await store.saveUserGuilds(userId, manageableGuilds, syncedAt);

      const payload: ConnectedServersResponse = {
        discordConnected: true,
        guilds: manageableGuilds,
        syncedAt,
      };
      res.json(payload);
    } catch (error) {
      next(error);
    }
  });

  // Tenant-isolated single guild lookup
  router.get('/:guildId', requireAuth, requireGuildAccess, (req: AuthenticatedRequest, res) => {
    res.json({
      guild: req.authorizedGuild,
    });
  });

  // Phase 3: List all 10 modular CARDOSO bots + live saved configuration for a verified guild
  router.get(
    '/:guildId/bots',
    requireAuth,
    requireGuildAccess,
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const guild = req.authorizedGuild!;
        const [modules, presence] = await Promise.all([
          botConfigStore.listGuildModules(guild.guildId),
          botConfigStore.getServerPresence(guild.guildId),
        ]);

        const payload: GuildBotConfigsResponse = {
          guildId: guild.guildId,
          guildName: guild.name,
          botPresent: Boolean(presence?.botPresent),
          suspended: Boolean(presence?.suspended),
          suspendedReason: presence?.suspendedReason ?? null,
          inviteUrl: buildDiscordBotInviteUrl(config.discordClientId, guild.guildId),
          storageEngine: botConfigStore.engine,
          modules,
        };

        res.json(payload);
      } catch (error) {
        next(error);
      }
    }
  );

  // Phase 3: Enable/disable a modular bot and persist validated configuration settings
  router.put(
    '/:guildId/bots/:botId',
    requireAuth,
    requireGuildAccess,
    async (req: AuthenticatedRequest, res, next) => {
      const parsed = updateBotConfigSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: 'Invalid bot configuration payload',
          details: parsed.error.flatten().fieldErrors,
        });
        return;
      }

      const rawBotId = req.params.botId;
      const botId = typeof rawBotId === 'string' ? rawBotId.trim().toLowerCase() : '';
      const guild = req.authorizedGuild!;

      try {
        const suspension = await botConfigStore.getServerSuspension(guild.guildId);
        if (suspension.suspended) {
          res.status(403).json({
            error: suspension.reason
              ? `This server is currently suspended by platform administration (${suspension.reason}). Contact CARDOSO support to restore access.`
              : 'This server is currently suspended by platform administration. Contact CARDOSO support to restore access.',
          });
          return;
        }

        const updated = await botConfigStore.upsertGuildModule({
          guildId: guild.guildId,
          guildName: guild.name,
          botId,
          enabled: parsed.data.enabled,
          config: parsed.data.config,
          updatedByUserId: req.authUser!.id,
        });

        res.json({
          guildId: guild.guildId,
          storageEngine: botConfigStore.engine,
          module: updated,
        });
      } catch (error) {
        if (error instanceof Error && error.message.startsWith('Unknown bot module')) {
          res.status(404).json({ error: error.message });
          return;
        }
        if (error instanceof Error && error.message.startsWith('Unknown configuration option')) {
          res.status(400).json({ error: error.message });
          return;
        }
        if (error instanceof Error && error.message.startsWith('Configuration option')) {
          res.status(400).json({ error: error.message });
          return;
        }
        next(error);
      }
    }
  );

  // Phase 4: Tenant-isolated server activity overview (moderation logs, tickets, XP leaderboard, workflows)
  router.get(
    '/:guildId/activity',
    requireAuth,
    requireGuildAccess,
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const guildId = req.authorizedGuild!.guildId;
        const [moderationLogs, dbTickets, legacyTickets, leaderboard, workflows] = await Promise.all([
          featureStore.listModerationLogs(guildId, undefined, 15),
          botConfigStore.listSupportTickets(guildId, 50),
          featureStore.listTickets(guildId, 15),
          featureStore.getLeaderboard(guildId, 10),
          featureStore.listWorkflows(guildId),
        ]);

        const seenTicketIds = new Set(dbTickets.map((t) => t.id));
        const tickets = [
          ...dbTickets,
          ...legacyTickets.filter((t) => !seenTicketIds.has(t.id)),
        ].slice(0, 50);

        const payload: GuildActivityOverviewResponse = {
          guildId,
          moderationLogs,
          tickets,
          leaderboard,
          workflows,
        };
        res.json(payload);
      } catch (error) {
        next(error);
      }
    }
  );

  return router;
}
