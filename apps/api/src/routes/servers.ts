import { Router } from 'express';
import type { ConnectedServersResponse } from '@cardoso/shared';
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

export interface ServersRouterDeps {
  config: ApiConfig;
  store: AuthStore;
  discordClient: DiscordOAuthClient;
}

export function createServersRouter({ config, store, discordClient }: ServersRouterDeps): Router {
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

  // Tenant-isolated single guild lookup (only allowed if user holds verified management rights)
  router.get('/:guildId', requireAuth, requireGuildAccess, (req: AuthenticatedRequest, res) => {
    res.json({
      guild: req.authorizedGuild,
    });
  });

  return router;
}
