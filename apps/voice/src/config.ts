import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { LogLevel } from '@cardoso/database';
import dotenv from 'dotenv';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const rootEnvPath = path.resolve(currentDir, '../../../.env');

dotenv.config({ path: rootEnvPath });
dotenv.config();

export interface VoiceRuntimeConfig {
  nodeEnv: string;
  logLevel: LogLevel;
  discordBotToken: string;
  whisperCppPath: string;
  whisperModelPath: string;
  piperTtsPath: string;
  piperVoiceModelPath: string;
  ffmpegPath: string;
  musicAllowedHosts: string[];
  botDataDir: string;
  databaseUrl: string;
}

export function loadVoiceConfig(overrides: Partial<VoiceRuntimeConfig> = {}): VoiceRuntimeConfig {
  const defaultSharedDataDir = path.resolve(currentDir, '../../api/data');
  const rawLogLevel = (overrides.logLevel ?? process.env.LOG_LEVEL ?? 'info').toLowerCase();
  const logLevel: LogLevel =
    rawLogLevel === 'debug' || rawLogLevel === 'warn' || rawLogLevel === 'error'
      ? rawLogLevel
      : 'info';

  const rawHosts = process.env.MUSIC_ALLOWED_HOSTS?.trim() ?? '';
  const extraHosts = rawHosts
    .split(',')
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);

  return {
    nodeEnv: overrides.nodeEnv ?? process.env.NODE_ENV ?? 'development',
    logLevel,
    discordBotToken: overrides.discordBotToken ?? process.env.DISCORD_BOT_TOKEN?.trim() ?? '',
    whisperCppPath: overrides.whisperCppPath ?? process.env.WHISPER_CPP_PATH?.trim() ?? '',
    whisperModelPath: overrides.whisperModelPath ?? process.env.WHISPER_MODEL_PATH?.trim() ?? '',
    piperTtsPath: overrides.piperTtsPath ?? process.env.PIPER_TTS_PATH?.trim() ?? '',
    piperVoiceModelPath:
      overrides.piperVoiceModelPath ?? process.env.PIPER_VOICE_MODEL_PATH?.trim() ?? '',
    ffmpegPath: overrides.ffmpegPath ?? (process.env.FFMPEG_PATH?.trim() || 'ffmpeg'),
    musicAllowedHosts: overrides.musicAllowedHosts ?? extraHosts,
    botDataDir: overrides.botDataDir ?? process.env.BOT_DATA_DIR?.trim() ?? defaultSharedDataDir,
    databaseUrl: overrides.databaseUrl ?? process.env.DATABASE_URL?.trim() ?? '',
  };
}
