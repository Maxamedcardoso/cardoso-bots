import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { LogLevel } from '@cardoso/database';
import dotenv from 'dotenv';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const rootEnvPath = path.resolve(currentDir, '../../../.env');

dotenv.config({ path: rootEnvPath });
dotenv.config();

const EPHEMERAL_DEV_SECRET = crypto.randomBytes(32).toString('hex');

export interface ApiConfig {
  nodeEnv: string;
  host: string;
  port: number;
  logLevel: LogLevel;
  corsOrigin: string;
  webBaseUrl: string;
  serveWebDist: boolean;
  webDistDir: string;
  databaseUrl: string;
  supportDataDir: string;
  authDataDir: string;
  botDataDir: string;
  sessionSecret: string;
  sessionTtlDays: number;
  discordClientId: string;
  discordClientSecret: string;
  discordRedirectUri: string;
  discordBotTokenConfigured: boolean;
  adminEmails: string[];
}

export function loadConfig(overrides: Partial<ApiConfig> = {}): ApiConfig {
  // Render.com and cloud hosts inject PORT; local dev uses API_PORT (default 4000)
  const parsedPort = Number(process.env.PORT ?? process.env.API_PORT ?? 4000);
  const port = Number.isFinite(parsedPort) && parsedPort > 0 ? parsedPort : 4000;
  const parsedTtl = Number(process.env.SESSION_TTL_DAYS ?? 7);
  const sessionTtlDays = Number.isFinite(parsedTtl) && parsedTtl > 0 ? parsedTtl : 7;

  const defaultDataDir = path.resolve(currentDir, '../data');
  const defaultWebDistDir = path.resolve(currentDir, '../../web/dist');
  const nodeEnv = overrides.nodeEnv ?? process.env.NODE_ENV ?? 'development';
  const host =
    overrides.host ??
    process.env.API_HOST?.trim() ??
    (nodeEnv === 'production' ? '0.0.0.0' : '127.0.0.1');

  const envSecret = overrides.sessionSecret ?? process.env.SESSION_SECRET?.trim() ?? '';
  if (nodeEnv === 'production' && envSecret.length < 32) {
    throw new Error('SESSION_SECRET must be at least 32 characters in production.');
  }

  const rawLogLevel = (overrides.logLevel ?? process.env.LOG_LEVEL ?? 'info').toLowerCase();
  const logLevel: LogLevel =
    rawLogLevel === 'debug' || rawLogLevel === 'warn' || rawLogLevel === 'error'
      ? rawLogLevel
      : 'info';

  const rawAdminEmails = process.env.ADMIN_EMAILS ?? '';
  const parsedAdminEmails = rawAdminEmails
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

  const renderExternalUrl = process.env.RENDER_EXTERNAL_URL?.trim().replace(/\/$/, '') || '';
  const webBaseUrl =
    overrides.webBaseUrl ??
    (process.env.WEB_BASE_URL?.trim() || renderExternalUrl || 'http://127.0.0.1:5173');
  const rawCors =
    overrides.corsOrigin ??
    (process.env.CORS_ORIGIN?.trim() || 'http://localhost:5173,http://127.0.0.1:5173');
  const corsList = Array.from(
    new Set(
      [...rawCors.split(','), webBaseUrl, renderExternalUrl]
        .map((s) => s.trim().replace(/\/$/, ''))
        .filter(Boolean)
    )
  ).join(',');

  const serveWebEnv = process.env.SERVE_WEB_DIST?.trim().toLowerCase();
  const serveWebDist =
    overrides.serveWebDist ??
    (serveWebEnv === 'true' ? true : serveWebEnv === 'false' ? false : nodeEnv === 'production');

  return {
    nodeEnv,
    host,
    port: overrides.port ?? port,
    logLevel,
    corsOrigin: corsList,
    webBaseUrl,
    serveWebDist,
    webDistDir: overrides.webDistDir || process.env.WEB_DIST_DIR?.trim() || defaultWebDistDir,
    databaseUrl: overrides.databaseUrl ?? process.env.DATABASE_URL?.trim() ?? '',
    supportDataDir: overrides.supportDataDir || process.env.SUPPORT_DATA_DIR?.trim() || defaultDataDir,
    authDataDir: overrides.authDataDir || process.env.AUTH_DATA_DIR?.trim() || defaultDataDir,
    botDataDir: overrides.botDataDir || process.env.BOT_DATA_DIR?.trim() || defaultDataDir,
    sessionSecret: envSecret.length >= 16 ? envSecret : EPHEMERAL_DEV_SECRET,
    sessionTtlDays: overrides.sessionTtlDays ?? sessionTtlDays,
    discordClientId: overrides.discordClientId ?? process.env.DISCORD_CLIENT_ID?.trim() ?? '',
    discordClientSecret:
      overrides.discordClientSecret ?? process.env.DISCORD_CLIENT_SECRET?.trim() ?? '',
    discordRedirectUri:
      overrides.discordRedirectUri ??
      (process.env.DISCORD_REDIRECT_URI?.trim() ||
        (renderExternalUrl
          ? `${renderExternalUrl}/api/auth/discord/callback`
          : `http://127.0.0.1:${port}/api/auth/discord/callback`)),
    discordBotTokenConfigured:
      overrides.discordBotTokenConfigured ?? Boolean(process.env.DISCORD_BOT_TOKEN?.trim()),
    adminEmails:
      overrides.adminEmails?.map((e) => e.trim().toLowerCase()).filter(Boolean) ??
      parsedAdminEmails,
  };
}

export function isDiscordOAuthConfigured(config: ApiConfig): boolean {
  return Boolean(
    config.discordClientId && config.discordClientSecret && config.discordRedirectUri
  );
}
