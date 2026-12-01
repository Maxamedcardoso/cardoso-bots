import { Router } from 'express';
import { CARDOSO_BOTS, getBotBySlug } from '@cardoso/shared';
import { z } from 'zod';

const botsQuerySchema = z.object({
  category: z
    .enum([
      'all',
      'ai-voice',
      'moderation-safety',
      'community-support',
      'engagement',
      'utility-analytics',
    ])
    .optional(),
  search: z.string().trim().max(80).optional(),
  resource: z.enum(['all', 'light', 'medium', 'heavy-optional']).optional(),
});

export function createBotsRouter(): Router {
  const router = Router();

  router.get('/', (req, res) => {
    const parsed = botsQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid query parameters',
        details: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const { category, search, resource } = parsed.data;
    const normalizedSearch = search?.toLowerCase() ?? '';

    const filtered = CARDOSO_BOTS.filter((bot) => {
      if (category && category !== 'all' && bot.category !== category) {
        return false;
      }
      if (resource && resource !== 'all' && bot.resourceProfile !== resource) {
        return false;
      }
      if (normalizedSearch.length > 0) {
        const haystack = [
          bot.name,
          bot.shortTagline,
          bot.summary,
          bot.categoryLabel,
          ...bot.languages,
          ...bot.capabilities,
          ...bot.commands.map((c) => `${c.name} ${c.description}`),
        ]
          .join(' ')
          .toLowerCase();
        return haystack.includes(normalizedSearch);
      }
      return true;
    });

    res.json({
      total: filtered.length,
      totalCataloged: CARDOSO_BOTS.length,
      bots: filtered,
    });
  });

  router.get('/:slug', (req, res) => {
    const slug = req.params.slug.trim().toLowerCase();
    const bot = getBotBySlug(slug);

    if (!bot) {
      res.status(404).json({
        error: 'Bot not found',
        slug,
      });
      return;
    }

    res.json({ bot });
  });

  return router;
}
