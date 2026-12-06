import type { AiProviderHealthItem } from '@cardoso/shared';
import type {
  AiProviderAdapter,
  ProviderGenerateInput,
  ProviderGenerateOutput,
} from '../types.js';

export class GeminiProviderAdapter implements AiProviderAdapter {
  public readonly name = 'google-gemini-free';
  public readonly kind = 'gemini-free' as const;
  public readonly model: string;
  private readonly apiKey: string;
  private readonly timeoutMs: number;
  private preferredEndpoint: 'ai-studio' | 'vertex-express' = 'ai-studio';

  constructor(options: { apiKey?: string; model?: string; timeoutMs?: number }) {
    this.apiKey = options.apiKey?.trim() ?? '';
    this.model = options.model?.trim() || 'gemini-2.5-flash';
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
        note: 'Set 1 official free-tier GEMINI_API_KEY in .env (no credit card required).',
      };
    }

    return {
      name: this.name,
      kind: this.kind,
      model: this.model,
      configured: true,
      reachable: true,
      note: 'Configured with 1 official Google AI Studio key (subject to official free-tier RPM/daily limits).',
    };
  }

  async generate(input: ProviderGenerateInput): Promise<ProviderGenerateOutput> {
    if (!this.isConfigured()) {
      throw new Error('GEMINI_API_KEY is not configured.');
    }

    const encodedModel = encodeURIComponent(this.model);
    const endpoints: Array<{ kind: 'ai-studio' | 'vertex-express'; url: string }> = [
      {
        kind: 'ai-studio',
        url: `https://generativelanguage.googleapis.com/v1beta/models/${encodedModel}:generateContent`,
      },
    ];

    // Newer Google AI Studio keys AND Vertex AI Express keys can both start with "AQ.".
    // Try Google AI Studio first (free-tier default), then fall back to Vertex AI Express if rejected with 401/403/404.
    if (this.apiKey.startsWith('AQ.')) {
      const vertexEndpoint = {
        kind: 'vertex-express' as const,
        url: `https://aiplatform.googleapis.com/v1/publishers/google/models/${encodedModel}:generateContent`,
      };
      if (this.preferredEndpoint === 'vertex-express') {
        endpoints.unshift(vertexEndpoint);
      } else {
        endpoints.push(vertexEndpoint);
      }
    }

    const contents = input.messages
      .filter((m) => m.role !== 'system')
      .map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }],
      }));

    // Gemini 2.5 Flash allocates internal thinking tokens inside maxOutputTokens;
    // keep a generous output floor so short chat replies never truncate to empty text.
    const isGemini25 = /2\.5/.test(this.model);
    const safeMaxOutputTokens = Math.max(input.maxTokens ?? 600, isGemini25 ? 1024 : 300);

    const requestBody = JSON.stringify({
      systemInstruction: {
        parts: [{ text: input.systemPrompt }],
      },
      contents,
      generationConfig: {
        temperature: input.temperature ?? 0.6,
        maxOutputTokens: safeMaxOutputTokens,
      },
    });

    let lastErrorMessage = 'Gemini API unavailable.';

    for (let i = 0; i < endpoints.length; i++) {
      const endpoint = endpoints[i]!;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), this.timeoutMs);

      try {
        const response = await fetch(endpoint.url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': this.apiKey,
          },
          signal: controller.signal,
          body: requestBody,
        });

        if (!response.ok) {
          const isAuthOrEndpointMismatch =
            response.status === 401 || response.status === 403 || response.status === 404;
          const hasNextEndpoint = i + 1 < endpoints.length;
          if (isAuthOrEndpointMismatch && hasNextEndpoint) {
            continue;
          }

          const statusText =
            response.status === 429
              ? 'free-tier quota/rate limit reached'
              : `HTTP ${response.status} on ${endpoint.kind}`;
          lastErrorMessage = `Gemini API unavailable (${statusText}).`;
          throw new Error(lastErrorMessage);
        }

        const data = (await response.json()) as {
          candidates?: Array<{
            content?: { parts?: Array<{ text?: string }> };
          }>;
          usageMetadata?: {
            promptTokenCount?: number;
            candidatesTokenCount?: number;
          };
        };

        const text =
          data.candidates?.[0]?.content?.parts
            ?.map((p) => p.text ?? '')
            .join('')
            .trim() ?? '';

        if (!text) {
          throw new Error('Gemini returned an empty response.');
        }

        this.preferredEndpoint = endpoint.kind;

        return {
          text,
          inputTokens: data.usageMetadata?.promptTokenCount,
          outputTokens: data.usageMetadata?.candidatesTokenCount,
        };
      } finally {
        clearTimeout(timer);
      }
    }

    throw new Error(lastErrorMessage);
  }
}
