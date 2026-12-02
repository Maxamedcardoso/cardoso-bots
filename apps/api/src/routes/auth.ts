import { Router, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import type { FileFeatureDataStore } from '@cardoso/database';
import type { AuthSessionResponse } from '@cardoso/shared';
import { z } from 'zod';
import {
  encryptSecret,
  generateOpaqueToken,
  hashToken,
  serializeCookie,
} from '../auth/crypto.js';
import {
  buildDiscordAvatarUrl,
  type DiscordOAuthClient,
} from '../auth/discordClient.js';
import {
  requireAuth,
  requireRole,
  SESSION_COOKIE_NAME,
  type AuthenticatedRequest,
} from '../auth/middleware.js';
import { hashPassword, verifyPassword } from '../auth/password.js';
import { filterManageableGuilds } from '../auth/permissions.js';
import type { AuthStore } from '../auth/store.js';
import { isDiscordOAuthConfigured, type ApiConfig } from '../config.js';

const registerSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(2, 'Display name must be at least 2 characters.')
    .max(60, 'Display name must be at most 60 characters.'),
  email: z.string().trim().email('Please enter a valid email address.').max(120),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters long.')
    .max(128, 'Password must be at most 128 characters.')
    .refine(
      (val) => /[A-Za-z]/.test(val) && /\d/.test(val),
      'Password must include at least one letter and one number.'
    ),
});

const loginSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.').max(120),
  password: z.string().min(1, 'Password is required.').max(128),
});

function sanitizeRelativeRedirect(rawPath: unknown): string {
  if (typeof rawPath !== 'string') return '/account';
  const trimmed = rawPath.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) {
    return '/account';
  }
  return trimmed;
}

export interface AuthRouterDeps {
  config: ApiConfig;
  store: AuthStore;
  featureStore?: FileFeatureDataStore;
  discordClient: DiscordOAuthClient;
  disableRateLimit?: boolean;
}

export function createAuthRouter({
  config,
  store,
  featureStore,
  discordClient,
  disableRateLimit = false,
}: AuthRouterDeps): Router {
  const router = Router();
  const isProd = config.nodeEnv === 'production';
  const sessionMaxAgeSeconds = config.sessionTtlDays * 24 * 60 * 60;
  const isAdminEmail = (email: string) => config.adminEmails.includes(email.trim().toLowerCase());

  const authRateLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 20,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: {
      error: 'Too many authentication attempts. Please wait 15 minutes and try again.',
    },
  });

  const setSessionCookie = (res: Response, rawToken: string) => {
    res.setHeader(
      'Set-Cookie',
      serializeCookie(SESSION_COOKIE_NAME, rawToken, {
        httpOnly: true,
        sameSite: 'Lax',
        secure: isProd,
        path: '/',
        maxAgeSeconds: sessionMaxAgeSeconds,
      })
    );
  };

  const clearSessionCookie = (res: Response) => {
    res.setHeader(
      'Set-Cookie',
      serializeCookie(SESSION_COOKIE_NAME, '', {
        httpOnly: true,
        sameSite: 'Lax',
        secure: isProd,
        path: '/',
        maxAgeSeconds: 0,
      })
    );
  };

  const issueSession = async (req: AuthenticatedRequest, res: Response, userId: string) => {
    const rawToken = generateOpaqueToken(32);
    const expiresAt = new Date(Date.now() + sessionMaxAgeSeconds * 1000).toISOString();

    await store.createSession({
      tokenHash: hashToken(rawToken),
      userId,
      expiresAt,
      userAgent: req.headers['user-agent'] ?? 'Unknown client',
      ipAddress: req.ip ?? '127.0.0.1',
    });

    setSessionCookie(res, rawToken);
    return expiresAt;
  };

  // Current authentication & OAuth configuration status
  router.get('/me', async (req: AuthenticatedRequest, res, next) => {
    try {
      const publicUser = req.authUser ? await store.toPublicUser(req.authUser) : null;
      const payload: AuthSessionResponse = {
        authenticated: Boolean(publicUser && req.authSession),
        user: publicUser,
        discordOAuthConfigured: isDiscordOAuthConfigured(config),
        discordRedirectUri: config.discordRedirectUri,
        sessionExpiresAt: req.authSession?.expiresAt ?? null,
      };
      res.json(payload);
    } catch (error) {
      next(error);
    }
  });

  // Register a new local CARDOSO BOTS user account
  const registerHandlers = disableRateLimit ? [] : [authRateLimiter];
  router.post('/register', ...registerHandlers, async (req: AuthenticatedRequest, res, next) => {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Validation failed',
        details: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    try {
      const existing = await store.findUserByEmail(parsed.data.email);
      if (existing) {
        res.status(409).json({
          error: 'An account with this email address already exists.',
        });
        return;
      }

      const passwordHash = await hashPassword(parsed.data.password);
      const assignedRole = isAdminEmail(parsed.data.email) ? 'ADMIN' : 'USER';
      const createdUser = await store.createUser({
        email: parsed.data.email,
        displayName: parsed.data.displayName,
        passwordHash,
        role: assignedRole,
      });

      const sessionExpiresAt = await issueSession(req, res, createdUser.id);
      const publicUser = await store.toPublicUser(createdUser);

      await featureStore
        ?.recordAuditEvent({
          severity: assignedRole === 'ADMIN' ? 'security' : 'info',
          category: 'auth',
          action: 'USER_REGISTERED',
          actorUserId: createdUser.id,
          targetId: createdUser.id,
          message: `New account registered (${createdUser.email}) with role ${assignedRole}.`,
        })
        .catch(() => undefined);

      res.status(201).json({
        authenticated: true,
        user: publicUser,
        sessionExpiresAt,
      });
    } catch (error) {
      next(error);
    }
  });

  // Sign in with email and password
  router.post('/login', ...registerHandlers, async (req: AuthenticatedRequest, res, next) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Validation failed',
        details: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    try {
      const user = await store.findUserByEmail(parsed.data.email);
      if (!user || !user.passwordHash) {
        await featureStore
          ?.recordAuditEvent({
            severity: 'security',
            category: 'auth',
            action: 'LOGIN_FAILED',
            message: `Failed login attempt for email ${parsed.data.email.trim().toLowerCase()}.`,
          })
          .catch(() => undefined);
        res.status(401).json({
          error: 'Invalid email or password.',
        });
        return;
      }

      const valid = await verifyPassword(parsed.data.password, user.passwordHash);
      if (!valid) {
        await featureStore
          ?.recordAuditEvent({
            severity: 'security',
            category: 'auth',
            action: 'LOGIN_FAILED',
            actorUserId: user.id,
            message: `Invalid password rejected for account ${user.email}.`,
          })
          .catch(() => undefined);
        res.status(401).json({
          error: 'Invalid email or password.',
        });
        return;
      }

      // Sync ADMIN promotion if operator added this user's email to ADMIN_EMAILS in .env
      let effectiveUser = user;
      if (isAdminEmail(user.email) && user.role !== 'ADMIN') {
        const promoted = await store.updateUserRole(user.id, 'ADMIN');
        if (promoted) {
          effectiveUser = promoted;
          await featureStore
            ?.recordAuditEvent({
              severity: 'security',
              category: 'rbac',
              action: 'ADMIN_EMAIL_PROMOTION',
              actorUserId: user.id,
              targetId: user.id,
              message: `Account ${user.email} promoted to ADMIN via ADMIN_EMAILS configuration.`,
            })
            .catch(() => undefined);
        }
      }

      // Rotate any prior session cookie cleanly
      if (req.authSession) {
        await store.deleteSessionById(req.authSession.id);
      }

      const now = new Date().toISOString();
      await store.updateUserLastLogin(effectiveUser.id, now);
      const sessionExpiresAt = await issueSession(req, res, effectiveUser.id);
      const publicUser = await store.toPublicUser({ ...effectiveUser, lastLoginAt: now });

      res.json({
        authenticated: true,
        user: publicUser,
        sessionExpiresAt,
      });
    } catch (error) {
      next(error);
    }
  });

  // Sign out current session
  router.post('/logout', async (req: AuthenticatedRequest, res, next) => {
    try {
      if (req.authSession) {
        await store.deleteSessionById(req.authSession.id);
      }
      clearSessionCookie(res);
      res.json({ authenticated: false, message: 'Signed out successfully.' });
    } catch (error) {
      next(error);
    }
  });

  // List active sessions belonging strictly to the signed-in user
  router.get('/sessions', requireAuth, async (req: AuthenticatedRequest, res, next) => {
    try {
      const sessions = await store.listValidSessionsForUser(
        req.authUser!.id,
        req.authSession?.id
      );
      res.json({ sessions });
    } catch (error) {
      next(error);
    }
  });

  // Revoke all sessions across all devices for the signed-in user
  router.post('/logout-all', requireAuth, async (req: AuthenticatedRequest, res, next) => {
    try {
      await store.deleteAllSessionsForUser(req.authUser!.id);
      clearSessionCookie(res);
      res.json({
        authenticated: false,
        message: 'All active sessions have been revoked.',
      });
    } catch (error) {
      next(error);
    }
  });

  // RBAC guard verification endpoint (Admin role check foundation for Phase 7)
  router.get(
    '/admin-check',
    requireAuth,
    requireRole('ADMIN'),
    (req: AuthenticatedRequest, res) => {
      res.json({
        authorized: true,
        role: req.authUser!.role,
        userId: req.authUser!.id,
      });
    }
  );

  // Start real Discord OAuth2 authorization flow
  router.get('/discord', async (req: AuthenticatedRequest, res, next) => {
    try {
      if (!isDiscordOAuthConfigured(config)) {
        res.status(503).json({
          error:
            'Discord OAuth2 is not configured yet. Set DISCORD_CLIENT_ID, DISCORD_CLIENT_SECRET, and DISCORD_REDIRECT_URI in your local .env file.',
          discordRedirectUri: config.discordRedirectUri,
        });
        return;
      }

      const rawState = generateOpaqueToken(24);
      const redirectTo = sanitizeRelativeRedirect(req.query.redirectTo);
      const now = Date.now();

      await store.createOAuthState({
        stateHash: hashToken(rawState),
        userId: req.authUser?.id ?? null,
        redirectTo,
        createdAt: new Date(now).toISOString(),
        expiresAt: new Date(now + 10 * 60 * 1000).toISOString(),
      });

      const authorizeUrl = discordClient.buildAuthorizeUrl(
        {
          clientId: config.discordClientId,
          clientSecret: config.discordClientSecret,
          redirectUri: config.discordRedirectUri,
        },
        rawState
      );

      res.redirect(302, authorizeUrl);
    } catch (error) {
      next(error);
    }
  });

  // Real Discord OAuth2 callback handler
  router.get('/discord/callback', async (req: AuthenticatedRequest, res, next) => {
    const webBase = config.webBaseUrl.replace(/\/$/, '');
    const errorParam = typeof req.query.error === 'string' ? req.query.error : null;

    if (errorParam) {
      res.redirect(302, `${webBase}/login?oauth_error=${encodeURIComponent(errorParam)}`);
      return;
    }

    const code = typeof req.query.code === 'string' ? req.query.code.trim() : '';
    const state = typeof req.query.state === 'string' ? req.query.state.trim() : '';

    if (!code || !state) {
      res.status(400).json({
        error: 'Missing Discord OAuth2 code or state parameter.',
      });
      return;
    }

    if (!isDiscordOAuthConfigured(config)) {
      res.status(503).json({
        error: 'Discord OAuth2 credentials are not configured on this server.',
      });
      return;
    }

    try {
      const stateRecord = await store.consumeOAuthState(hashToken(state));
      if (!stateRecord) {
        res.status(400).json({
          error: 'Invalid or expired OAuth2 state token. Please restart Discord sign-in.',
        });
        return;
      }

      const tokenResponse = await discordClient.exchangeCode(
        {
          clientId: config.discordClientId,
          clientSecret: config.discordClientSecret,
          redirectUri: config.discordRedirectUri,
        },
        code
      );

      const discordProfile = await discordClient.fetchCurrentUser(tokenResponse.access_token);
      const rawGuilds = await discordClient.fetchCurrentUserGuilds(tokenResponse.access_token);

      const now = new Date().toISOString();
      const manageableGuilds = filterManageableGuilds(rawGuilds, now);

      let targetUserId: string;

      if (stateRecord.userId) {
        // Linking Discord to an already signed-in CARDOSO account
        targetUserId = stateRecord.userId;
      } else {
        // Sign in or register via Discord OAuth2
        const existingLink = await store.findDiscordAccountByDiscordId(discordProfile.id);
        if (existingLink) {
          targetUserId = existingLink.userId;
        } else {
          const email =
            discordProfile.email?.trim().toLowerCase() ||
            `discord_${discordProfile.id}@users.cardosobots.local`;
          const existingEmailUser = await store.findUserByEmail(email);

          if (existingEmailUser) {
            targetUserId = existingEmailUser.id;
          } else {
            const newUser = await store.createUser({
              email,
              displayName: discordProfile.global_name || discordProfile.username,
              passwordHash: null,
              role: 'USER',
            });
            targetUserId = newUser.id;
          }
        }
      }

      const tokenExpiresAt = new Date(
        Date.now() + Math.max(60, tokenResponse.expires_in) * 1000
      ).toISOString();

      await store.upsertDiscordAccount({
        userId: targetUserId,
        discordId: discordProfile.id,
        username: discordProfile.username,
        globalName: discordProfile.global_name,
        avatarUrl: buildDiscordAvatarUrl(discordProfile.id, discordProfile.avatar),
        accessTokenEnc: encryptSecret(tokenResponse.access_token, config.sessionSecret),
        refreshTokenEnc: tokenResponse.refresh_token
          ? encryptSecret(tokenResponse.refresh_token, config.sessionSecret)
          : null,
        tokenExpiresAt,
        connectedAt: now,
        lastSyncedAt: now,
      });

      await store.saveUserGuilds(targetUserId, manageableGuilds, now);
      await store.updateUserLastLogin(targetUserId, now);

      // Issue a fresh HttpOnly session cookie if not already authenticated as that user
      if (!req.authSession || req.authUser?.id !== targetUserId) {
        await issueSession(req, res, targetUserId);
      }

      const separator = stateRecord.redirectTo.includes('?') ? '&' : '?';
      res.redirect(302, `${webBase}${stateRecord.redirectTo}${separator}discord=connected`);
    } catch (error) {
      if (error instanceof Error && error.message === 'DISCORD_ACCOUNT_LINKED_TO_OTHER_USER') {
        res.redirect(302, `${webBase}/account?oauth_error=discord_already_linked`);
        return;
      }
      next(error);
    }
  });

  // Disconnect Discord account and clear cached guild list
  router.post('/discord/disconnect', requireAuth, async (req: AuthenticatedRequest, res, next) => {
    try {
      await store.deleteDiscordAccountByUserId(req.authUser!.id);
      const publicUser = await store.toPublicUser(req.authUser!);
      res.json({
        disconnected: true,
        user: publicUser,
      });
    } catch (error) {
      next(error);
    }
  });

  return router;
}
