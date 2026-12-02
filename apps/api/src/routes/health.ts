import { Router } from 'express';
import type { StorageEngineKind } from '@cardoso/shared';

export function createHealthRouter(storageEngine: StorageEngineKind = 'local-file-fallback'): Router {
  const router = Router();

  router.get('/', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'cardoso-bots-api',
      phase: 7,
      storageEngine,
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    });
  });

  return router;
}
