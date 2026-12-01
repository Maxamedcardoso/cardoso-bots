import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const rootEnvPath = path.resolve(currentDir, '../../../.env');

dotenv.config({ path: rootEnvPath });
dotenv.config();

const EPHEMERAL_DEV_SECRET = crypto.randomBytes(32).toString('hex');

export interface ApiConfig {
  nodeEnv: string;
  port: number;
  corsOrigin: string;
  webBaseUrl: string;
  supportDataDir: string;
  authDataDir: string;
  sessionSecret: string;
  sessionTtlDays: number;
  discordClientId: string;
  discordClientSecret: string;
  discordRedirectUri: string;
}

export function loadConfig(overrides: Partial<ApiConfig> = {}): ApiConfig {
  const parsedPort = Number(process.env.API_PORT ?? 4000);
  const port = Number.isFinite(parsedPort) && parsedPort > 0 ? parsedPort : 4000;
  const parsedTtl = Number(process.env.SESSION_TTL_DAYS ?? 7);
  const sessionTtlDays = Number.isFinite(parsedTtl) && parsedTtl > 0 ? parsedTtl : 7;

  const defaultDataDir = path.resolve(currentDir, '../data');
  const nodeEnv = overrides.nodeEnv ?? process.env.NODE_ENV ?? 'development';

  const envSecret = overrides.sessionSecret ?? process.env.SESSION_SECRET?.trim() ?? '';
  if (nodeEnv === 'production' && envSecret.length < 32) {
    throw new Error('SESSION_SECRET must be at least 32 characters in production.');
  }

  return {
    nodeEnv,
    port: overrides.port ?? port,
    corsOrigin:
      overrides.corsOrigin ??
      process.env.CORS_ORIGIN ??
      'http://localhost:5173,http://127.0.0.1:5173',
    webBaseUrl: overrides.webBaseUrl ?? process.env.WEB_BASE_URL ?? 'http://127.0.0.1:5173',
    supportDataDir: overrides.supportDataDir ?? process.env.SUPPORT_DATA_DIR ?? defaultDataDir,
    authDataDir: overrides.authDataDir ?? process.env.AUTH_DATA_DIR ?? defaultDataDir,
    sessionSecret: envSecret.length >= 16 ? envSecret : EPHEMERAL_DEV_SECRET,
    sessionTtlDays: overrides.sessionTtlDays ?? sessionTtlDays,
    discordClientId: overrides.discordClientId ?? process.env.DISCORD_CLIENT_ID?.trim() ?? '',
    discordClientSecret:
      overrides.discordClientSecret ?? process.env.DISCORD_CLIENT_SECRET?.trim() ?? '',
    discordRedirectUri:
      overrides.discordRedirectUri ??
      process.env.DISCORD_REDIRECT_URI?.trim() ??
      `http://127.0.0.1:${port}/api/auth/discord/callback`,
  };
}

export function isDiscordOAuthConfigured(config: ApiConfig): boolean {
  return Boolean(
    config.discordClientId && config.discordClientSecret && config.discordRedirectUri
  );
}
