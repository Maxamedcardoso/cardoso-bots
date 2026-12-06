import { createLogger, type StructuredLogger } from '@cardoso/database';
import type { AiEngineStatusResponse, AiLanguageCode } from '@cardoso/shared';
import { guardPromptInput, UserRateLimiter } from './guardrails.js';
import { detectLanguage, getLanguageDisplayName } from './language.js';
import { ConversationMemoryStore } from './memory.js';
import { buildSystemPrompt, normalizePersonality } from './personalities.js';
import { GeminiProviderAdapter } from './providers/geminiAdapter.js';
import { OllamaProviderAdapter } from './providers/ollamaAdapter.js';
import { OpenAiCompatibleProviderAdapter } from './providers/openaiCompatibleAdapter.js';
import type {
  AiChatInput,
  AiChatMessage,
  AiChatOutput,
  AiEngineEnvConfig,
  AiProviderAdapter,
  AiTranslateInput,
  AiTranslateOutput,
} from './types.js';

export class CentralAiEngine {
  private readonly providers: AiProviderAdapter[];
  private readonly logger: StructuredLogger;
  private readonly rateLimiter: UserRateLimiter;
  private readonly providerCooldownUntil = new Map<string, number>();
  public readonly memory: ConversationMemoryStore;

  constructor(options: {
    providers?: AiProviderAdapter[];
    env?: AiEngineEnvConfig;
    logger?: StructuredLogger;
    rateLimiter?: UserRateLimiter;
    memory?: ConversationMemoryStore;
  } = {}) {
    this.logger = options.logger ?? createLogger('cardoso-ai-engine');
    this.rateLimiter = options.rateLimiter ?? new UserRateLimiter(8, 60_000);
    this.memory = options.memory ?? new ConversationMemoryStore();

    if (options.providers) {
      this.providers = options.providers;
    } else {
      const env = options.env ?? {};
      this.providers = [
        new GeminiProviderAdapter({
          apiKey: env.geminiApiKey ?? process.env.GEMINI_API_KEY,
          model: env.geminiModel ?? process.env.GEMINI_MODEL,
          timeoutMs: env.requestTimeoutMs,
        }),
        new OpenAiCompatibleProviderAdapter({
          apiKey: env.groqApiKey ?? process.env.GROQ_API_KEY,
          baseUrl: env.groqBaseUrl ?? process.env.GROQ_BASE_URL,
          model: env.groqModel ?? process.env.GROQ_MODEL,
          timeoutMs: env.requestTimeoutMs,
        }),
        new OllamaProviderAdapter({
          baseUrl: env.ollamaBaseUrl ?? process.env.OLLAMA_BASE_URL,
          model: env.ollamaModel ?? process.env.OLLAMA_MODEL,
          timeoutMs: env.requestTimeoutMs,
        }),
      ];
    }
  }

  async getStatus(): Promise<AiEngineStatusResponse> {
    const providerHealth = await Promise.all(this.providers.map((p) => p.checkHealth()));
    return {
      neverSilentPaidSwitch: true,
      freeFirstNotice:
        'Free-First AI Chain: tries 1 official free-tier online provider (Gemini -> optional Groq), then falls back automatically to Local Ollama. Never silently switches to paid billing and never claims free tiers are unlimited.',
      providers: providerHealth,
      timestamp: new Date().toISOString(),
    };
  }

  async chat(input: AiChatInput): Promise<AiChatOutput> {
    const startedAt = Date.now();
    const rateCheck = this.rateLimiter.checkAndConsume(input.userId);
    if (!rateCheck.allowed) {
      throw new Error(
        `Rate limit reached. Please wait ${rateCheck.retryAfterSeconds}s before sending another AI request.`
      );
    }

    const guard = guardPromptInput(input.prompt);
    if (!guard.allowed) {
      throw new Error(guard.reason ?? 'Prompt rejected by safety guardrails.');
    }

    const detectedLanguage = detectLanguage(guard.sanitizedPrompt);
    const personality = normalizePersonality(input.personality);
    const baseSystemPrompt =
      input.systemPromptOverride ?? buildSystemPrompt(personality, detectedLanguage);
    const systemPrompt = input.extraSystemInstruction
      ? `${baseSystemPrompt} ${input.extraSystemInstruction}`
      : baseSystemPrompt;

    const guildScope = input.guildId ?? 'web-console';
    const history: AiChatMessage[] =
      input.customHistory !== undefined
        ? [...input.customHistory]
        : this.memory.getHistory(guildScope, input.userId);
    const messages: AiChatMessage[] = [
      ...history,
      { role: 'user', content: guard.sanitizedPrompt },
    ];

    const resolvedTemperature =
      typeof input.temperature === 'number'
        ? input.temperature
        : personality === 'coder'
          ? 0.3
          : 0.7;
    const resolvedMaxTokens =
      typeof input.maxTokens === 'number' ? Math.max(64, Math.min(1200, input.maxTokens)) : 600;

    const result = await this.executeWithFallback(
      {
        systemPrompt,
        messages,
        maxTokens: resolvedMaxTokens,
        temperature: resolvedTemperature,
      },
      input.allowOllamaFallback !== false
    );

    if (!input.skipDefaultMemory) {
      this.memory.appendTurn(
        guildScope,
        input.userId,
        guard.sanitizedPrompt,
        result.text,
        input.memoryRetentionDays ?? 7
      );
    }

    return {
      reply: result.text,
      providerName: result.provider.name,
      providerKind: result.provider.kind,
      model: result.provider.model,
      detectedLanguage,
      usedFallback: result.usedFallback,
      latencyMs: Date.now() - startedAt,
    };
  }

  async translate(input: AiTranslateInput): Promise<AiTranslateOutput> {
    const startedAt = Date.now();
    const rateCheck = this.rateLimiter.checkAndConsume(input.userId);
    if (!rateCheck.allowed) {
      throw new Error(
        `Rate limit reached. Please wait ${rateCheck.retryAfterSeconds}s before translating again.`
      );
    }

    const guard = guardPromptInput(input.text);
    if (!guard.allowed) {
      throw new Error(guard.reason ?? 'Text rejected by safety guardrails.');
    }

    const sourceLanguage = detectLanguage(guard.sanitizedPrompt);
    const resolvedTarget: AiLanguageCode =
      input.targetLanguage === 'auto'
        ? sourceLanguage === 'so'
          ? 'en'
          : 'so'
        : input.targetLanguage;

    const targetName = getLanguageDisplayName(resolvedTarget);
    const sourceName = getLanguageDisplayName(sourceLanguage);

    const systemPrompt = [
      'You are CARDOSO TRANSLATOR, a precise multilingual Discord translator specializing in Somali (Soomaali), English, and Arabic (العربية).',
      `Translate the user's message naturally from ${sourceName} into ${targetName}.`,
      'Preserve meaning, tone, informal/slang nuance, and Discord markdown formatting.',
      'Output ONLY the translated text without commentary or extra wrappers.',
    ].join(' ');

    const result = await this.executeWithFallback(
      {
        systemPrompt,
        messages: [{ role: 'user', content: guard.sanitizedPrompt }],
        maxTokens: 500,
        temperature: 0.2,
      },
      input.allowOllamaFallback !== false
    );

    return {
      translatedText: result.text,
      sourceLanguage,
      targetLanguage: resolvedTarget,
      providerName: result.provider.name,
      model: result.provider.model,
      usedFallback: result.usedFallback,
      latencyMs: Date.now() - startedAt,
    };
  }

  private async executeWithFallback(
    payload: {
      systemPrompt: string;
      messages: AiChatMessage[];
      maxTokens: number;
      temperature: number;
    },
    allowOllamaFallback: boolean
  ): Promise<{ text: string; provider: AiProviderAdapter; usedFallback: boolean }> {
    const eligibleProviders = this.providers.filter((provider) => {
      if (provider.kind === 'ollama-local' && !allowOllamaFallback) {
        return false;
      }
      return provider.isConfigured();
    });

    if (eligibleProviders.length === 0) {
      throw new Error(
        'No AI provider is currently configured. Add 1 free-tier GEMINI_API_KEY (or GROQ_API_KEY) to .env, or start local Ollama (`ollama pull qwen2.5:3b`).'
      );
    }

    const now = Date.now();
    const healthyProviders = eligibleProviders.filter((p) => {
      const until = this.providerCooldownUntil.get(p.name) ?? 0;
      return until <= now;
    });
    const orderedProviders = healthyProviders.length > 0 ? healthyProviders : eligibleProviders;
    const skippedEarlier = orderedProviders[0] !== eligibleProviders[0];

    const failureReasons: string[] = [];

    for (let i = 0; i < orderedProviders.length; i++) {
      const provider = orderedProviders[i]!;
      try {
        const output = await provider.generate(payload);
        this.providerCooldownUntil.delete(provider.name);
        const usedFallback = skippedEarlier || i > 0;
        if (usedFallback) {
          this.logger.info('Central AI Engine succeeded via automatic fallback provider', {
            provider: provider.name,
            model: provider.model,
            priorFailures: failureReasons.length,
          });
        }
        return {
          text: output.text,
          provider,
          usedFallback,
        };
      } catch (error) {
        const reason = error instanceof Error ? error.message : 'Unknown provider error';
        if (/(HTTP 401|HTTP 403|HTTP 404)/i.test(reason)) {
          this.providerCooldownUntil.set(provider.name, Date.now() + 10 * 60_000);
        } else if (/(429|quota|rate limit)/i.test(reason)) {
          this.providerCooldownUntil.set(provider.name, Date.now() + 45_000);
        }
        failureReasons.push(`${provider.name}: ${reason}`);
        this.logger.warn('AI provider attempt failed, trying next fallback if available', {
          provider: provider.name,
          reason,
        });
      }
    }

    throw new Error(
      `All configured free AI providers are currently unavailable or reached their free-tier limits (${failureReasons.join(' | ')}). CARDOSO BOTS never silently switches to paid APIs — please retry shortly or start local Ollama.`
    );
  }
}
