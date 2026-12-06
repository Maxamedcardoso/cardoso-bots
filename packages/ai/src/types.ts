import type { AiLanguageCode, AiPersonalityId, AiProviderHealthItem } from '@cardoso/shared';

export type AiProviderKind = 'gemini-free' | 'openai-compatible-free' | 'ollama-local';

export interface AiChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface ProviderGenerateInput {
  systemPrompt: string;
  messages: AiChatMessage[];
  maxTokens?: number;
  temperature?: number;
}

export interface ProviderGenerateOutput {
  text: string;
  inputTokens?: number;
  outputTokens?: number;
}

export interface AiProviderAdapter {
  readonly name: string;
  readonly kind: AiProviderKind;
  readonly model: string;
  isConfigured(): boolean;
  checkHealth(): Promise<AiProviderHealthItem>;
  generate(input: ProviderGenerateInput): Promise<ProviderGenerateOutput>;
}

export interface AiChatInput {
  prompt: string;
  userId: string;
  guildId?: string;
  personality?: AiPersonalityId;
  allowOllamaFallback?: boolean;
  memoryRetentionDays?: number;
  extraSystemInstruction?: string;
  systemPromptOverride?: string;
  customHistory?: AiChatMessage[];
  skipDefaultMemory?: boolean;
  temperature?: number;
  maxTokens?: number;
}

export interface AiChatOutput {
  reply: string;
  providerName: string;
  providerKind: AiProviderKind;
  model: string;
  detectedLanguage: AiLanguageCode;
  usedFallback: boolean;
  latencyMs: number;
}

export interface AiTranslateInput {
  text: string;
  targetLanguage: 'so' | 'en' | 'ar' | 'auto';
  userId: string;
  allowOllamaFallback?: boolean;
}

export interface AiTranslateOutput {
  translatedText: string;
  sourceLanguage: AiLanguageCode;
  targetLanguage: AiLanguageCode;
  providerName: string;
  model: string;
  usedFallback: boolean;
  latencyMs: number;
}

export interface AiEngineEnvConfig {
  geminiApiKey?: string;
  geminiModel?: string;
  groqApiKey?: string;
  groqBaseUrl?: string;
  groqModel?: string;
  ollamaBaseUrl?: string;
  ollamaModel?: string;
  requestTimeoutMs?: number;
}
