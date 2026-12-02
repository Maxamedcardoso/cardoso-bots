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

    const isVertexExpressKey = this.apiKey.startsWith('AQ.');
    const url = isVertexExpressKey
      ? `https://aiplatform.googleapis.com/v1/publishers/google/models/${encodeURIComponent(
          this.model
        )}:generateContent`
      : `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
          this.model
        )}:generateContent`;

    const contents = input.messages
      .filter((m) => m.role !== 'system')
      .map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }],
      }));

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': this.apiKey,
        },
        signal: controller.signal,
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: input.systemPrompt }],
          },
          contents,
          generationConfig: {
            temperature: input.temperature ?? 0.6,
            maxOutputTokens: input.maxTokens ?? 600,
          },
        }),
      });

      if (!response.ok) {
        const statusText =
          response.status === 429
            ? 'free-tier quota/rate limit reached'
            : response.status === 403 && isVertexExpressKey
              ? 'HTTP 403 (Vertex AI API disabled on project — enable aiplatform.googleapis.com or use an AIza... Google AI Studio key)'
              : `HTTP ${response.status}`;
        throw new Error(`Gemini API unavailable (${statusText}).`);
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

      return {
        text,
        inputTokens: data.usageMetadata?.promptTokenCount,
        outputTokens: data.usageMetadata?.candidatesTokenCount,
      };
    } finally {
      clearTimeout(timer);
    }
  }
}
