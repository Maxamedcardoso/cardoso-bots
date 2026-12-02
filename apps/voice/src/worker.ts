import { createLogger } from '@cardoso/database';
import { loadVoiceConfig } from './config.js';
import { probeVoiceToolchain } from './diagnostics.js';

/**
 * Independent Phase 5 Voice Worker diagnostic & health entrypoint (`npm run dev:voice`).
 * Keeps heavy voice/audio dependencies isolated from the lightweight Web/API server on 8GB RAM laptops.
 */
async function startVoiceWorker() {
  const config = loadVoiceConfig();
  const logger = createLogger('cardoso-voice-worker', { minLevel: config.logLevel });
  const diagnostics = await probeVoiceToolchain(config);

  logger.info('CARDOSO VOICE AI Worker diagnostics ready (Single-Speaker MVP)', {
    mode: diagnostics.mode,
    zeroSecretRecording: diagnostics.zeroSecretRecording,
    storeRecordingsByDefault: diagnostics.storeRecordingsByDefault,
    binaries: diagnostics.binaries.map((b) => ({ name: b.name, available: b.available })),
  });

  if (!config.discordBotToken) {
    logger.warn(
      'DISCORD_BOT_TOKEN is not set in .env. Set your token and start `npm run dev:bot` to handle /voice and /music commands.'
    );
    return;
  }

  logger.info(
    'Voice runtime bridge is active inside @cardoso/bot (`npm run dev:bot`). Use `/voice join`, `/voice listen`, `/voice stop`, `/voice leave`, and `/music play` in Discord.'
  );
}

void startVoiceWorker();
