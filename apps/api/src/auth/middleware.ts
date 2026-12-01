import type { NextFunction, Request, Response } from 'express';
import type { ConnectedGuild, UserRole } from '@cardoso/shared';
import { hashToken, parseCookies } from './crypto.js';
import type { AuthStore, StoredSessionRecord, StoredUserRecord } from './store.js';

export const SESSION_COOKIE_NAME = 'cardoso_session';

export interface AuthenticatedRequest extends Request {
  authUser?: StoredUserRecord;
  authSession?: StoredSessionRecord;
  authorizedGuild?: ConnectedGuild;
}

export function createAttachSessionMiddleware(store: AuthStore) {
  return async (req: AuthenticatedRequest, _res: Response, next: NextFunction) => {
    try {
      const cookies = parseCookies(req.headers.cookie);
      const rawToken = cookies[SESSION_COOKIE_NAME];
      if (!rawToken) {
        next();
        return;
      }

      const session = await store.findValidSessionByTokenHash(hashToken(rawToken));
      if (!session) {
        next();
        return;
      }

      const user = await store.findUserById(session.userId);
      if (!user) {
        next();
        return;
      }

      req.authSession = session;
      req.authUser = user;
      next();
    } catch (error) {
      next(error);
    }
  };
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  if (!req.authUser || !req.authSession) {
    res.status(401).json({
      error: 'Authentication required. Please sign in to access this resource.',
    });
    return;
  }
  next();
}

export function requireRole(role: UserRole) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.authUser || !req.authSession) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    if (req.authUser.role !== role) {
      res.status(403).json({
        error: 'Forbidden: administrator privileges are required for this endpoint.',
      });
      return;
    }

    next();
  };
}

export function createRequireGuildAccessMiddleware(store: AuthStore) {
  return async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      if (!req.authUser || !req.authSession) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }

      const rawGuildId = req.params.guildId;
      const guildId = typeof rawGuildId === 'string' ? rawGuildId.trim() : '';
      if (!guildId) {
        res.status(400).json({ error: 'Guild ID is required.' });
        return;
      }

      const guildRecord = await store.getUserGuilds(req.authUser.id);
      const guild = guildRecord?.guilds.find((g) => g.guildId === guildId);

      if (!guild) {
        res.status(403).json({
          error:
            'Forbidden: you do not hold verified Owner, Administrator, or Manage Server permission for this Discord server.',
        });
        return;
      }

      req.authorizedGuild = guild;
      next();
    } catch (error) {
      next(error);
    }
  };
}
