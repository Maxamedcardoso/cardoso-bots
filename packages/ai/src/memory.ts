import type { AiChatMessage } from './types.js';

interface UserMemoryBucket {
  optIn: boolean;
  messages: AiChatMessage[];
  updatedAt: number;
  expiresAt: number | null;
}

const MAX_STORED_MESSAGES = 12;

/**
 * Privacy-first, user-controlled conversation memory store.
 * Disabled (optIn: false) by default until the user explicitly opts in.
 * Strictly isolated per (guildId, userId).
 */
export class ConversationMemoryStore {
  private readonly buckets = new Map<string, UserMemoryBucket>();

  private key(guildId: string, userId: string): string {
    return `${guildId}::${userId}`;
  }

  private getValidBucket(guildId: string, userId: string): UserMemoryBucket | null {
    const k = this.key(guildId, userId);
    const bucket = this.buckets.get(k);
    if (!bucket) return null;

    if (bucket.expiresAt && bucket.expiresAt <= Date.now()) {
      this.buckets.delete(k);
      return null;
    }
    return bucket;
  }

  getStatus(guildId: string, userId: string): {
    optIn: boolean;
    storedTurns: number;
    expiresAt: string | null;
  } {
    const bucket = this.getValidBucket(guildId, userId);
    return {
      optIn: Boolean(bucket?.optIn),
      storedTurns: bucket ? Math.floor(bucket.messages.length / 2) : 0,
      expiresAt: bucket?.expiresAt ? new Date(bucket.expiresAt).toISOString() : null,
    };
  }

  setOptIn(guildId: string, userId: string, optIn: boolean, retentionDays = 7): void {
    const k = this.key(guildId, userId);
    if (!optIn) {
      this.buckets.delete(k);
      return;
    }

    const existing = this.getValidBucket(guildId, userId);
    const ttlMs = Math.max(1, retentionDays) * 24 * 60 * 60 * 1000;
    this.buckets.set(k, {
      optIn: true,
      messages: existing?.messages ?? [],
      updatedAt: Date.now(),
      expiresAt: Date.now() + ttlMs,
    });
  }

  clear(guildId: string, userId: string): void {
    const existing = this.getValidBucket(guildId, userId);
    if (!existing) return;
    existing.messages = [];
    existing.updatedAt = Date.now();
  }

  getHistory(guildId: string, userId: string): AiChatMessage[] {
    const bucket = this.getValidBucket(guildId, userId);
    if (!bucket || !bucket.optIn) return [];
    return [...bucket.messages];
  }

  appendTurn(
    guildId: string,
    userId: string,
    userMessage: string,
    assistantReply: string,
    retentionDays = 7
  ): void {
    const bucket = this.getValidBucket(guildId, userId);
    if (!bucket || !bucket.optIn) return;

    const ttlMs = Math.max(1, retentionDays) * 24 * 60 * 60 * 1000;
    bucket.messages.push(
      { role: 'user', content: userMessage },
      { role: 'assistant', content: assistantReply }
    );
    if (bucket.messages.length > MAX_STORED_MESSAGES) {
      bucket.messages = bucket.messages.slice(bucket.messages.length - MAX_STORED_MESSAGES);
    }
    bucket.updatedAt = Date.now();
    bucket.expiresAt = Date.now() + ttlMs;
  }
}
