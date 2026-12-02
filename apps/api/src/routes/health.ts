import { Router } from 'express';
import type { StorageEngineKind } from '@cardoso/shared';

export function createHealthRouter(storageEngine: StorageEngineKind = 'local-file-fallback'): Router {
  const router = Router();

  router.get('/', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'cardoso-bots-api',
      version: '1.0.0',
      phase: 8,
      storageEngine,
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    });
  });

  return router;
}
