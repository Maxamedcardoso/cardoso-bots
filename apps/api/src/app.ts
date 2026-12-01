import express, { type NextFunction, type Request, type Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { loadConfig, type ApiConfig } from './config.js';
import { createHealthRouter } from './routes/health.js';
import { createBotsRouter } from './routes/bots.js';
import { createPlatformRouter } from './routes/platform.js';
import { createSupportRouter } from './routes/support.js';

export interface CreateAppOptions extends Partial<ApiConfig> {
  disableRateLimit?: boolean;
}

export function createApp(options: CreateAppOptions = {}): express.Express {
  const config = loadConfig(options);
  const app = express();

  app.disable('x-powered-by');
  app.use(helmet());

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
      methods: ['GET', 'POST', 'OPTIONS'],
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

  app.use('/api/health', createHealthRouter());
  app.use('/api/bots', createBotsRouter());
  app.use('/api/platform', createPlatformRouter(config.nodeEnv));
  app.use('/api/support', createSupportRouter(config.supportDataDir, options.disableRateLimit));

  app.use('/api/*', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found' });
  });

  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    const status = err.message.includes('CORS') ? 403 : 500;
    res.status(status).json({
      error: status === 403 ? err.message : 'Internal server error',
    });
  });

  return app;
}
