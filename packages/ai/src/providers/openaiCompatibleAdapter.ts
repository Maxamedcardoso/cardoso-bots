import type { AiProviderHealthItem } from '@cardoso/shared';
import type {
  AiProviderAdapter,
  ProviderGenerateInput,
  ProviderGenerateOutput,
} from '../types.js';

export class OpenAiCompatibleProviderAdapter implements AiProviderAdapter {
  public readonly name = 'groq-openai-compatible-free';
  public readonly kind = 'openai-compatible-free' as const;
  public readonly model: string;
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly timeoutMs: number;

  constructor(options: {
    apiKey?: string;
    baseUrl?: string;
    model?: string;
    timeoutMs?: number;
  }) {
    this.apiKey = options.apiKey?.trim() ?? '';
    this.baseUrl = (options.baseUrl?.trim() || 'https://api.groq.com/openai/v1').replace(/\/$/, '');
    this.model = options.model?.trim() || 'llama-3.1-8b-instant';
    this.timeoutMs = options.timeoutMs ?? 20_000;
  }

  isConfigured(): boolean {
    return this.apiKey.length > 0;
  }

  async checkHealth(): Promise<AiProviderHealthItem> {
    if (!this.isConfigured()) {
      return {
        name: this.name,
        kind: this.kind,
        model: this.model,
        configured: false,
        reachable: false,
        note: 'Optional secondary free-tier provider. Set 1 official GROQ_API_KEY in .env for cloud fallback.',
      };
    }

    return {
      name: this.name,
      kind: this.kind,
      model: this.model,
      configured: true,
      reachable: true,
      note: 'Configured with 1 official OpenAI-compatible free-tier key (subject to provider rate caps).',
    };
  }

  async generate(input: ProviderGenerateInput): Promise<ProviderGenerateOutput> {
    if (!this.isConfigured()) {
      throw new Error('GROQ_API_KEY is not configured.');
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const response = await fetch(`${this.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.apiKey}`,
        },
        signal: controller.signal,
        body: JSON.stringify({
          model: this.model,
          temperature: input.temperature ?? 0.6,
          max_tokens: input.maxTokens ?? 600,
          messages: [
            { role: 'system', content: input.systemPrompt },
            ...input.messages.filter((m) => m.role !== 'system'),
          ],
        }),
      });

      if (!response.ok) {
        const statusText = response.status === 429 ? 'free-tier quota/rate limit reached' : `HTTP ${response.status}`;
        throw new Error(`Secondary AI provider unavailable (${statusText}).`);
      }

      const data = (await response.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
        usage?: { prompt_tokens?: number; completion_tokens?: number };
      };

      const text = data.choices?.[0]?.message?.content?.trim() ?? '';
      if (!text) {
        throw new Error('Secondary AI provider returned an empty response.');
      }

      return {
        text,
        inputTokens: data.usage?.prompt_tokens,
        outputTokens: data.usage?.completion_tokens,
      };
    } finally {
      clearTimeout(timer);
    }
  }
}
