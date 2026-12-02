import type { AiProviderHealthItem } from '@cardoso/shared';
import type {
  AiProviderAdapter,
  ProviderGenerateInput,
  ProviderGenerateOutput,
} from '../types.js';

export class OllamaProviderAdapter implements AiProviderAdapter {
  public readonly name = 'ollama-local';
  public readonly kind = 'ollama-local' as const;
  public model: string;
  private readonly baseUrl: string;
  private readonly timeoutMs: number;

  constructor(options: { baseUrl?: string; model?: string; timeoutMs?: number }) {
    this.baseUrl = (options.baseUrl?.trim() || 'http://127.0.0.1:11434').replace(/\/$/, '');
    this.model = options.model?.trim() || 'qwen2.5:3b';
    this.timeoutMs = options.timeoutMs ?? 45_000;
  }

  private async discoverInstalledModel(signal: AbortSignal): Promise<string | null> {
    try {
      const res = await fetch(`${this.baseUrl}/api/tags`, { method: 'GET', signal });
      if (!res.ok) return null;
      const data = (await res.json()) as { models?: Array<{ name?: string }> };
      const installed = (data.models ?? [])
        .map((m) => m.name ?? '')
        .filter((name) => name.length > 0 && !/embed/i.test(name));
      return installed[0] ?? null;
    } catch {
      return null;
    }
  }

  isConfigured(): boolean {
    return this.baseUrl.length > 0;
  }

  async checkHealth(): Promise<AiProviderHealthItem> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);

    try {
      const response = await fetch(`${this.baseUrl}/api/tags`, {
        method: 'GET',
        signal: controller.signal,
      });

      if (!response.ok) {
        return {
          name: this.name,
          kind: this.kind,
          model: this.model,
          configured: true,
          reachable: false,
          note: `Ollama responded with HTTP ${response.status}. Start Ollama locally to enable offline fallback.`,
        };
      }

      const data = (await response.json()) as { models?: Array<{ name?: string }> };
      const installed = (data.models ?? []).map((m) => m.name ?? '').filter(Boolean);
      const hasTarget = installed.some(
        (m) => m === this.model || m.startsWith(`${this.model.split(':')[0]}:`)
      );

      return {
        name: this.name,
        kind: this.kind,
        model: this.model,
        configured: true,
        reachable: true,
        note: hasTarget
          ? `Local Ollama online (${installed.length} model(s) ready, 100% free & offline).`
          : `Local Ollama online, run \`ollama pull ${this.model}\` for 8GB RAM fallback.`,
      };
    } catch {
      return {
        name: this.name,
        kind: this.kind,
        model: this.model,
        configured: true,
        reachable: false,
        note: `Local Ollama not running at ${this.baseUrl}. Start Ollama and run \`ollama pull ${this.model}\` when needed.`,
      };
    } finally {
      clearTimeout(timer);
    }
  }

  async generate(input: ProviderGenerateInput): Promise<ProviderGenerateOutput> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    const requestModel = (modelId: string) =>
      fetch(`${this.baseUrl}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          model: modelId,
          stream: false,
          options: {
            temperature: input.temperature ?? 0.6,
            num_predict: input.maxTokens ?? 500,
          },
          messages: [
            { role: 'system', content: input.systemPrompt },
            ...input.messages.filter((m) => m.role !== 'system'),
          ],
        }),
      });

    try {
      let response = await requestModel(this.model);

      // If configured Ollama model isn't pulled yet (HTTP 404), auto-use an already installed local model (e.g. llama3.2:latest).
      if (response.status === 404) {
        const installed = await this.discoverInstalledModel(controller.signal);
        if (installed && installed !== this.model) {
          this.model = installed;
          response = await requestModel(this.model);
        }
      }

      if (!response.ok) {
        throw new Error(`Local Ollama failed (HTTP ${response.status}).`);
      }

      const data = (await response.json()) as {
        message?: { content?: string };
        prompt_eval_count?: number;
        eval_count?: number;
      };

      const text = data.message?.content?.trim() ?? '';
      if (!text) {
        throw new Error('Local Ollama returned an empty response.');
      }

      return {
        text,
        inputTokens: data.prompt_eval_count,
        outputTokens: data.eval_count,
      };
    } finally {
      clearTimeout(timer);
    }
  }
}
