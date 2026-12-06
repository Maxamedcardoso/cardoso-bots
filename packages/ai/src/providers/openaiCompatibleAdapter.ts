import type { AiProviderHealthItem } from '@cardoso/shared';
import type {
  AiProviderAdapter,
  ProviderGenerateInput,
  ProviderGenerateOutput,
} from '../types.js';

export class OpenAiCompatibleProviderAdapter implements AiProviderAdapter {
  public readonly name = 'groq-openai-compatible-free';
  public readonly kind = 'openai-compatible-free' as const;
  public model: string;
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
    this.model = options.model?.trim() || 'openai/gpt-oss-120b';
    this.timeoutMs = options.timeoutMs ?? 20_000;
  }

  private async discoverFallbackChatModel(signal: AbortSignal): Promise<string | null> {
    try {
      const res = await fetch(`${this.baseUrl}/models`, {
        method: 'GET',
        headers: { Authorization: `Bearer ${this.apiKey}` },
        signal,
      });
      if (!res.ok) return null;
      const payload = (await res.json()) as { data?: Array<{ id?: string }> };
      const candidates = (payload.data ?? [])
        .map((m) => m.id ?? '')
        .filter(
          (id) =>
            id.length > 0 &&
            !/(whisper|tts|orpheus|guard|safeguard|embed|rerank|vision-only|allam)/i.test(id)
        );
      if (candidates.length === 0) return null;
      return (
        candidates.find((id) => /gpt-oss-120b/i.test(id)) ??
        candidates.find((id) => /llama-3\.3-70b/i.test(id)) ??
        candidates.find((id) => /gpt-oss-20b/i.test(id)) ??
        candidates.find((id) => /qwen|llama|gpt-oss/i.test(id)) ??
        candidates[0] ??
        null
      );
    } catch {
      return null;
    }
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

    const requestModel = (modelId: string) => {
      const isReasoningModel = /gpt-oss|qwen3|r1/i.test(modelId);
      const bodyPayload: Record<string, unknown> = {
        model: modelId,
        temperature: input.temperature ?? 0.6,
        max_tokens: Math.max(input.maxTokens ?? 600, isReasoningModel ? 550 : 250),
        messages: [
          { role: 'system', content: input.systemPrompt },
          ...input.messages.filter((m) => m.role !== 'system'),
        ],
      };
      if (/gpt-oss/i.test(modelId)) {
        bodyPayload.reasoning_effort = 'low';
      }

      return fetch(`${this.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.apiKey}`,
        },
        signal: controller.signal,
        body: JSON.stringify(bodyPayload),
      });
    };

    try {
      let response = await requestModel(this.model);

      // If a provider retires the configured model (HTTP 404) or hits per-model RPM cap (HTTP 429),
      // try one alternate active free chat model on the same provider before falling back to local Ollama.
      if (response.status === 404 || response.status === 429) {
        const discovered = await this.discoverFallbackChatModel(controller.signal);
        const altModel =
          discovered && discovered !== this.model
            ? discovered
            : this.model === 'openai/gpt-oss-120b'
              ? 'openai/gpt-oss-20b'
              : this.model === 'openai/gpt-oss-20b'
                ? 'openai/gpt-oss-120b'
                : null;
        if (altModel && altModel !== this.model) {
          const retryResponse = await requestModel(altModel);
          if (retryResponse.ok) {
            if (response.status === 404) {
              this.model = altModel;
            }
            response = retryResponse;
          }
        }
      }

      if (!response.ok) {
        const statusText =
          response.status === 429 ? 'free-tier quota/rate limit reached' : `HTTP ${response.status}`;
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
