import { createLogger } from '@cardoso/database';
import { loadBotConfig } from './config.js';
import { CardosoBotEngine } from './engine.js';

const config = loadBotConfig();
const logger = createLogger('cardoso-bot-engine', { minLevel: config.logLevel });
const engine = new CardosoBotEngine(config, logger);

const handleSignal = async (signal: string) => {
  logger.info(`Received ${signal}, stopping Bot Engine`);
  await engine.stop();
  process.exit(0);
};

process.on('SIGINT', () => void handleSignal('SIGINT'));
process.on('SIGTERM', () => void handleSignal('SIGTERM'));

void engine.start().catch((error) => {
  logger.error('Fatal error starting CARDOSO Bot Engine', { error });
  process.exitCode = 1;
});
