import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { LogLevel } from '@cardoso/database';
import dotenv from 'dotenv';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const rootEnvPath = path.resolve(currentDir, '../../../.env');

dotenv.config({ path: rootEnvPath });
dotenv.config();

export interface BotRuntimeConfig {
  nodeEnv: string;
  logLevel: LogLevel;
  discordBotToken: string;
  discordClientId: string;
  discordDevGuildId: string;
  enablePrivilegedIntents: boolean;
  databaseUrl: string;
  botDataDir: string;
  keepAliveUrl: string;
  keepAliveIntervalMs: number;
}

function resolveKeepAliveUrl(explicitUrl?: string, webBaseUrl?: string): string {
  const raw = explicitUrl?.trim() || '';
  let candidate = raw;
  if (!candidate && webBaseUrl?.trim()) {
    const trimmedBase = webBaseUrl.trim().replace(/\/+$/, '');
    if (trimmedBase.startsWith('https://')) {
      candidate = `${trimmedBase}/api/health`;
    }
  }
  if (!candidate) return '';
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:') return '';
    const host = parsed.hostname.toLowerCase();
    if (host === 'localhost' || host === '127.0.0.1' || host === '0.0.0.0' || host === '::1') {
      return '';
    }
    return parsed.toString();
  } catch {
    return '';
  }
}

export function loadBotConfig(overrides: Partial<BotRuntimeConfig> = {}): BotRuntimeConfig {
  const defaultSharedDataDir = path.resolve(currentDir, '../../api/data');
  const envBotDataDir = process.env.BOT_DATA_DIR?.trim() ?? '';
  const resolvedBotDataDir =
    overrides.botDataDir ||
    (envBotDataDir && envBotDataDir !== './data' ? envBotDataDir : defaultSharedDataDir);
  const rawLogLevel = (overrides.logLevel ?? process.env.LOG_LEVEL ?? 'info').toLowerCase();
  const logLevel: LogLevel =
    rawLogLevel === 'debug' || rawLogLevel === 'warn' || rawLogLevel === 'error'
      ? rawLogLevel
      : 'info';

  const rawIntervalMinutes = Number(process.env.KEEP_ALIVE_INTERVAL_MINUTES ?? 5);
  const clampedMinutes = Number.isFinite(rawIntervalMinutes)
    ? Math.max(1, Math.min(60, Math.round(rawIntervalMinutes)))
    : 5;

  return {
    nodeEnv: overrides.nodeEnv ?? process.env.NODE_ENV ?? 'development',
    logLevel,
    discordBotToken: overrides.discordBotToken ?? process.env.DISCORD_BOT_TOKEN?.trim() ?? '',
    discordClientId: overrides.discordClientId ?? process.env.DISCORD_CLIENT_ID?.trim() ?? '',
    discordDevGuildId: overrides.discordDevGuildId ?? process.env.DISCORD_DEV_GUILD_ID?.trim() ?? '',
    enablePrivilegedIntents:
      overrides.enablePrivilegedIntents ??
      process.env.DISCORD_ENABLE_PRIVILEGED_INTENTS?.trim().toLowerCase() === 'true',
    databaseUrl: overrides.databaseUrl ?? process.env.DATABASE_URL?.trim() ?? '',
    botDataDir: resolvedBotDataDir,
    keepAliveUrl:
      overrides.keepAliveUrl ??
      resolveKeepAliveUrl(process.env.KEEP_ALIVE_URL, process.env.WEB_BASE_URL),
    keepAliveIntervalMs: overrides.keepAliveIntervalMs ?? clampedMinutes * 60 * 1000,
  };
}
