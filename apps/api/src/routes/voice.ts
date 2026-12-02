import { Router } from 'express';
import { probeVoiceToolchain } from '@cardoso/voice';

export function createVoiceRouter(): Router {
  const router = Router();

  router.get('/status', async (_req, res, next) => {
    try {
      const diagnostics = await probeVoiceToolchain();
      res.json(diagnostics);
    } catch (error) {
      next(error);
    }
  });

  return router;
}
