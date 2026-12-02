import { Router } from 'express';
import type { BackgroundJobScheduler } from '@cardoso/database';
import {
  CARDOSO_BOTS,
  DEVELOPMENT_PHASES,
  FREE_FIRST_MATRIX,
  type PlatformEngineStatusResponse,
  type PlatformStatusResponse,
  type StorageEngineKind,
} from '@cardoso/shared';
import type { ApiConfig } from '../config.js';

export interface PlatformRouterDeps {
  config: ApiConfig;
  storageEngine: StorageEngineKind;
  jobScheduler: BackgroundJobScheduler;
}

export function createPlatformRouter({
  config,
  storageEngine,
  jobScheduler,
}: PlatformRouterDeps): Router {
  const router = Router();

  router.get('/status', (_req, res) => {
    const payload: PlatformStatusResponse = {
      brand: 'CARDOSO BOTS',
      tagline: 'Intelligence That Brings Communities Together.',
      version: '0.6.0',
      currentPhase: 6,
      environment: config.nodeEnv,
      apiStatus: 'online',
      totalBotsCataloged: CARDOSO_BOTS.length,
      phases: [...DEVELOPMENT_PHASES],
      freeFirstMatrix: [...FREE_FIRST_MATRIX],
      timestamp: new Date().toISOString(),
    };

    res.json(payload);
  });

  router.get('/engine', (_req, res) => {
    const payload: PlatformEngineStatusResponse = {
      phase: 6,
      storageEngine,
      databaseUrlConfigured: Boolean(config.databaseUrl),
      discordBotTokenConfigured: config.discordBotTokenConfigured,
      discordClientIdConfigured: Boolean(config.discordClientId),
      registeredModulesCount: CARDOSO_BOTS.length,
      jobs: jobScheduler.getStatuses(),
      timestamp: new Date().toISOString(),
    };

    res.json(payload);
  });

  return router;
}
