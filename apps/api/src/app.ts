import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { CentralAiEngine } from '@cardoso/ai';
import {
  BackgroundJobScheduler,
  createLogger,
  FileBotConfigStore,
  FileFeatureDataStore,
  PrismaBotConfigStore,
  type BotConfigStore,
  type StructuredLogger,
} from '@cardoso/database';
import { LiveDiscordOAuthClient, type DiscordOAuthClient } from './auth/discordClient.js';
import { createAttachSessionMiddleware } from './auth/middleware.js';
import { PrismaAuthStore } from './auth/prismaAuthStore.js';
import { FileAuthStore, type AuthStore } from './auth/store.js';
import { loadConfig, type ApiConfig } from './config.js';
import { createAdminRouter } from './routes/admin.js';
import { createAiRouter } from './routes/ai.js';
import { createAuthRouter } from './routes/auth.js';
import { createBotsRouter } from './routes/bots.js';
import { createDashboardRouter } from './routes/dashboard.js';
import { createHealthRouter } from './routes/health.js';
import { createPlatformRouter } from './routes/platform.js';
import { createServersRouter } from './routes/servers.js';
import { createSupportRouter } from './routes/support.js';
import { createVoiceRouter } from './routes/voice.js';

export interface CreateAppOptions extends Partial<ApiConfig> {
  disableRateLimit?: boolean;
  authStore?: AuthStore;
  botConfigStore?: BotConfigStore;
  featureStore?: FileFeatureDataStore;
  aiEngine?: CentralAiEngine;
  discordClient?: DiscordOAuthClient;
  logger?: StructuredLogger;
  jobScheduler?: BackgroundJobScheduler;
  startBackgroundJobs?: boolean;
}

export function createApp(options: CreateAppOptions = {}): express.Express {
  const config = loadConfig(options);
  const logger =
    options.logger ??
    createLogger('cardoso-bots-api', {
      minLevel: config.nodeEnv === 'test' ? 'error' : config.logLevel,
    });
  const authStore = options.authStore ?? new FileAuthStore(config.authDataDir);
  const botConfigStore = options.botConfigStore ?? new FileBotConfigStore(config.botDataDir);
  const featureStore = options.featureStore ?? new FileFeatureDataStore(config.botDataDir);
  const aiEngine = options.aiEngine ?? new CentralAiEngine({ logger });
  const discordClient = options.discordClient ?? new LiveDiscordOAuthClient();
  const jobScheduler = options.jobScheduler ?? new BackgroundJobScheduler(logger);

  if (jobScheduler.getStatuses().length === 0) {
    jobScheduler.register({
      name: 'session-and-state-cleanup',
      description: 'Prunes expired auth sessions and single-use OAuth CSRF states',
      intervalMs: 10 * 60 * 1000,
      handler: async () => {
        if (authStore instanceof PrismaAuthStore) {
          const stats = await authStore.pruneExpiredRecords();
          logger.debug('Pruned expired PostgreSQL auth records', stats);
        }
      },
    });

    jobScheduler.register({
      name: 'engine-health-heartbeat',
      description: 'Records periodic API & storage engine health metrics',
      intervalMs: 5 * 60 * 1000,
      handler: async () => {
        logger.debug('Engine heartbeat verified', {
          storageEngine: botConfigStore.engine,
          uptimeSeconds: Math.round(process.uptime()),
        });
      },
    });
  }

  if (options.startBackgroundJobs) {
    jobScheduler.startAll(true);
  }

  const app = express();

  app.disable('x-powered-by');
  if (config.nodeEnv === 'production') {
    // Required behind Render.com / Nginx reverse proxies for Secure cookies & accurate rate-limit IPs
    app.set('trust proxy', 1);
  }
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
          fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
          imgSrc: ["'self'", 'data:', 'https://cdn.discordapp.com'],
          mediaSrc: ["'self'", 'https:'],
          connectSrc: ["'self'"],
        },
      },
    })
  );

  const allowedOrigins = config.corsOrigin
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || allowedOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(new Error('CORS policy rejected this origin.'));
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    })
  );

  app.use(express.json({ limit: '64kb' }));

  if (!options.disableRateLimit) {
    app.use(
      '/api',
      rateLimit({
        windowMs: 60 * 1000,
        limit: 120,
        standardHeaders: 'draft-7',
        legacyHeaders: false,
      })
    );
  }

  app.use(createAttachSessionMiddleware(authStore));

  const prismaBotStore =
    botConfigStore instanceof PrismaBotConfigStore ? botConfigStore : null;

  app.use('/api/health', createHealthRouter(botConfigStore.engine));
  app.use('/api/bots', createBotsRouter());
  app.use('/api/ai', createAiRouter(aiEngine, options.disableRateLimit));
  app.use('/api/voice', createVoiceRouter());
  app.use(
    '/api/platform',
    createPlatformRouter({
      config,
      storageEngine: botConfigStore.engine,
      jobScheduler,
    })
  );
  app.use(
    '/api/support',
    createSupportRouter(config.supportDataDir, options.disableRateLimit, prismaBotStore)
  );
  app.use(
    '/api/auth',
    createAuthRouter({
      config,
      store: authStore,
      featureStore,
      discordClient,
      disableRateLimit: options.disableRateLimit,
    })
  );
  app.use(
    '/api/servers',
    createServersRouter({
      config,
      store: authStore,
      botConfigStore,
      featureStore,
      discordClient,
    })
  );
  app.use(
    '/api/dashboard',
    createDashboardRouter({
      config,
      authStore,
      botConfigStore,
      featureStore,
    })
  );
  app.use(
    '/api/admin',
    createAdminRouter({
      config,
      authStore,
      botConfigStore,
      featureStore,
      aiEngine,
      jobScheduler,
    })
  );

  app.use('/api/*', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found' });
  });

  // Production / Render single-service mode: serve compiled React SPA (apps/web/dist) on non-API routes
  const indexHtmlPath = path.join(config.webDistDir, 'index.html');
  if (config.serveWebDist && fs.existsSync(indexHtmlPath)) {
    app.use(
      express.static(config.webDistDir, {
        index: false,
        maxAge: '1h',
      })
    );
    app.get('*', (_req, res) => {
      res.sendFile(indexHtmlPath);
    });
  }

  app.use((err: Error, req: Request, res: Response, _next: NextFunction) => {
    const status = err.message.includes('CORS') ? 403 : 500;
    if (status >= 500) {
      logger.error('Unhandled API request error', { error: err });
      void featureStore
        .recordAuditEvent({
          severity: 'error',
          category: 'system',
          action: 'UNHANDLED_API_ERROR',
          message: `${req.method} ${req.path}: ${err.message}`,
        })
        .catch(() => undefined);
    }
    res.status(status).json({
      error: status === 403 ? err.message : 'Internal server error',
    });
  });

  return app;
}
