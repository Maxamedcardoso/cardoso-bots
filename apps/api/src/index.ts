import {
  BackgroundJobScheduler,
  createLogger,
  disconnectPrisma,
  FileBotConfigStore,
  PrismaBotConfigStore,
  probePostgresConnection,
} from '@cardoso/database';
import { createApp } from './app.js';
import { PrismaAuthStore } from './auth/prismaAuthStore.js';
import { FileAuthStore } from './auth/store.js';
import { loadConfig } from './config.js';

async function bootstrap() {
  const config = loadConfig();
  const logger = createLogger('cardoso-bots-api', { minLevel: config.logLevel });
  const jobScheduler = new BackgroundJobScheduler(logger);

  const pgProbe = await probePostgresConnection(config.databaseUrl);

  const authStore =
    pgProbe.connected && pgProbe.client
      ? new PrismaAuthStore(pgProbe.client)
      : new FileAuthStore(config.authDataDir);

  const botConfigStore =
    pgProbe.connected && pgProbe.client
      ? new PrismaBotConfigStore(pgProbe.client)
      : new FileBotConfigStore(config.botDataDir);

  if (pgProbe.connected) {
    logger.info('Connected to PostgreSQL via Prisma ORM');
  } else {
    logger.warn(
      'PostgreSQL not reachable — running in transparent local-file-fallback mode (run npm run db:up && npm run db:push to activate PostgreSQL)',
      { reason: pgProbe.error }
    );
  }

  const app = createApp({
    ...config,
    authStore,
    botConfigStore,
    logger,
    jobScheduler,
    startBackgroundJobs: true,
  });

  const server = app.listen(config.port, config.host, () => {
    logger.info('CARDOSO BOTS API server started', {
      url: `http://${config.host}:${config.port}`,
      environment: config.nodeEnv,
      storageEngine: botConfigStore.engine,
      serveWebDist: config.serveWebDist,
    });
  });

  const shutdown = async (signal: string) => {
    logger.info(`Received ${signal}, shutting down API cleanly`);
    jobScheduler.stopAll();
    server.close(async () => {
      await disconnectPrisma();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

void bootstrap();
