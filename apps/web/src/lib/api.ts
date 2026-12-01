import {
  CARDOSO_BOTS,
  DEVELOPMENT_PHASES,
  FREE_FIRST_MATRIX,
  getBotBySlug,
  type BotDefinition,
  type PlatformStatusResponse,
  type SupportInquiryInput,
  type SupportInquiryReceipt,
} from '@cardoso/shared';

export interface BotsApiResult {
  bots: BotDefinition[];
  source: 'api' | 'local-catalog';
}

export interface SingleBotApiResult {
  bot: BotDefinition | null;
  source: 'api' | 'local-catalog';
}

export interface PlatformApiResult {
  data: PlatformStatusResponse;
  apiReachable: boolean;
}

function buildFallbackPlatformStatus(): PlatformStatusResponse {
  return {
    brand: 'CARDOSO BOTS',
    tagline: 'Intelligence That Brings Communities Together.',
    version: '0.1.0',
    currentPhase: 1,
    environment: 'static-preview',
    apiStatus: 'online',
    totalBotsCataloged: CARDOSO_BOTS.length,
    phases: [...DEVELOPMENT_PHASES],
    freeFirstMatrix: [...FREE_FIRST_MATRIX],
    timestamp: new Date().toISOString(),
  };
}

export async function fetchBots(params?: {
  category?: string;
  search?: string;
  resource?: string;
}): Promise<BotsApiResult> {
  const query = new URLSearchParams();
  if (params?.category && params.category !== 'all') query.set('category', params.category);
  if (params?.search?.trim()) query.set('search', params.search.trim());
  if (params?.resource && params.resource !== 'all') query.set('resource', params.resource);

  const queryString = query.toString();
  const url = queryString ? `/api/bots?${queryString}` : '/api/bots';

  try {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const payload = (await response.json()) as { bots: BotDefinition[] };
    return { bots: payload.bots, source: 'api' };
  } catch {
    const searchLower = params?.search?.trim().toLowerCase() ?? '';
    const filtered = CARDOSO_BOTS.filter((bot) => {
      if (params?.category && params.category !== 'all' && bot.category !== params.category) {
        return false;
      }
      if (params?.resource && params.resource !== 'all' && bot.resourceProfile !== params.resource) {
        return false;
      }
      if (searchLower) {
        const text = [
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
        return text.includes(searchLower);
      }
      return true;
    });

    return { bots: [...filtered], source: 'local-catalog' };
  }
}

export async function fetchBotBySlug(slug: string): Promise<SingleBotApiResult> {
  try {
    const response = await fetch(`/api/bots/${encodeURIComponent(slug)}`);
    if (response.status === 404) {
      return { bot: null, source: 'api' };
    }
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const payload = (await response.json()) as { bot: BotDefinition };
    return { bot: payload.bot, source: 'api' };
  } catch {
    return { bot: getBotBySlug(slug) ?? null, source: 'local-catalog' };
  }
}

export async function fetchPlatformStatus(): Promise<PlatformApiResult> {
  try {
    const response = await fetch('/api/platform/status');
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const data = (await response.json()) as PlatformStatusResponse;
    return { data, apiReachable: true };
  } catch {
    return { data: buildFallbackPlatformStatus(), apiReachable: false };
  }
}

export async function submitSupportInquiry(
  input: SupportInquiryInput
): Promise<SupportInquiryReceipt> {
  const response = await fetch('/api/support/inquiries', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(input),
  });

  const body = (await response.json().catch(() => ({}))) as {
    error?: string;
    details?: Record<string, string[]>;
  } & Partial<SupportInquiryReceipt>;

  if (!response.ok) {
    const firstFieldError = body.details
      ? Object.values(body.details)
          .flat()
          .find(Boolean)
      : undefined;
    throw new Error(firstFieldError ?? body.error ?? 'Unable to submit support inquiry right now.');
  }

  return body as SupportInquiryReceipt;
}
