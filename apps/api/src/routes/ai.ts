import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import type { CentralAiEngine } from '@cardoso/ai';
import { z } from 'zod';
import { requireAuth, type AuthenticatedRequest } from '../auth/middleware.js';

const aiChatSchema = z.object({
  prompt: z.string().trim().min(1, 'Prompt is required.').max(2000),
  personality: z.enum(['helpful-global', 'formal', 'community', 'coder']).optional(),
  allowOllamaFallback: z.boolean().optional(),
});

const aiTranslateSchema = z.object({
  text: z.string().trim().min(1, 'Text to translate is required.').max(2000),
  to: z.enum(['so', 'en', 'ar', 'auto']).default('auto'),
});

export function createAiRouter(aiEngine: CentralAiEngine, disableRateLimit = false): Router {
  const router = Router();

  const aiLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: 12,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: {
      error: 'Too many AI requests from this client. Please wait a minute before trying again.',
    },
  });

  // Publicly inspects configured Free-First providers (never exposes API keys)
  router.get('/status', async (_req, res, next) => {
    try {
      const status = await aiEngine.getStatus();
      res.json(status);
    } catch (error) {
      next(error);
    }
  });

  const guardHandlers = disableRateLimit ? [requireAuth] : [requireAuth, aiLimiter];

  router.post('/chat', ...guardHandlers, async (req: AuthenticatedRequest, res) => {
    const parsed = aiChatSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Validation failed',
        details: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    try {
      const result = await aiEngine.chat({
        prompt: parsed.data.prompt,
        userId: req.authUser!.id,
        guildId: `web:${req.authUser!.id}`,
        personality: parsed.data.personality,
        allowOllamaFallback: parsed.data.allowOllamaFallback,
      });
      res.json(result);
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unable to generate AI response.';
      const status = msg.includes('security guardrails') ? 400 : msg.includes('Rate limit') ? 429 : 503;
      res.status(status).json({ error: msg });
    }
  });

  router.post('/translate', ...guardHandlers, async (req: AuthenticatedRequest, res) => {
    const parsed = aiTranslateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Validation failed',
        details: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    try {
      const result = await aiEngine.translate({
        text: parsed.data.text,
        targetLanguage: parsed.data.to,
        userId: req.authUser!.id,
      });
      res.json(result);
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unable to translate text.';
      const status = msg.includes('security guardrails') ? 400 : msg.includes('Rate limit') ? 429 : 503;
      res.status(status).json({ error: msg });
    }
  });

  return router;
}
