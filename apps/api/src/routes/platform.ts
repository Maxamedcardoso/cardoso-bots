import { Router } from 'express';
import {
  CARDOSO_BOTS,
  DEVELOPMENT_PHASES,
  FREE_FIRST_MATRIX,
  type PlatformStatusResponse,
} from '@cardoso/shared';

export function createPlatformRouter(nodeEnv: string): Router {
  const router = Router();

  router.get('/status', (_req, res) => {
    const payload: PlatformStatusResponse = {
      brand: 'CARDOSO BOTS',
      tagline: 'Intelligence That Brings Communities Together.',
      version: '0.2.0',
      currentPhase: 2,
      environment: nodeEnv,
      apiStatus: 'online',
      totalBotsCataloged: CARDOSO_BOTS.length,
      phases: [...DEVELOPMENT_PHASES],
      freeFirstMatrix: [...FREE_FIRST_MATRIX],
      timestamp: new Date().toISOString(),
    };

    res.json(payload);
  });

  return router;
}
