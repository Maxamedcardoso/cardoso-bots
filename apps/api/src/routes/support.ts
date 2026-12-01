import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import type { PrismaBotConfigStore } from '@cardoso/database';
import { z } from 'zod';
import { saveSupportInquiry } from '../storage/inquiryStore.js';

const supportInquirySchema = z.object({
  name: z.string().trim().min(2, 'Please provide your name (at least 2 characters).').max(80),
  email: z.string().trim().email('Please provide a valid email address.').max(120),
  topic: z.enum(['general', 'bot-setup', 'self-hosting', 'security', 'partnership']),
  serverSize: z.enum(['under-100', '100-1000', '1000-10000', '10000-plus', 'not-applicable']),
  message: z
    .string()
    .trim()
    .min(15, 'Please include at least 15 characters describing your inquiry.')
    .max(2000),
});

export function createSupportRouter(
  supportDataDir: string,
  disableRateLimit = false,
  prismaStore?: PrismaBotConfigStore | null
): Router {
  const router = Router();

  if (!disableRateLimit) {
    router.use(
      rateLimit({
        windowMs: 15 * 60 * 1000,
        limit: 10,
        standardHeaders: 'draft-7',
        legacyHeaders: false,
        message: {
          error:
            'Too many support inquiries from this IP. Please wait 15 minutes before trying again.',
        },
      })
    );
  }

  router.post('/inquiries', async (req, res, next) => {
    const parsed = supportInquirySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Validation failed',
        details: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    try {
      const receipt = prismaStore
        ? await prismaStore.saveSupportInquiry(parsed.data)
        : await saveSupportInquiry(supportDataDir, parsed.data);
      res.status(201).json(receipt);
    } catch (error) {
      next(error);
    }
  });

  return router;
}
