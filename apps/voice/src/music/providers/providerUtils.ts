import type { MusicSourceKind, ProviderHealthStatus } from './types.js';

export const CARDOSO_MUSIC_USER_AGENT = 'CARDOSO-BOTS/2.0 (Discord Music Engine)';

export async function fetchJsonWithTimeout<T>(
  url: string,
  options: {
    timeoutMs?: number;
    headers?: Record<string, string>;
    method?: 'GET' | 'POST';
    body?: string;
  } = {}
): Promise<{ ok: boolean; status: number; data: T | null; error?: string }> {
  const timeoutMs = options.timeoutMs ?? 6500;
  try {
    const res = await fetch(url, {
      method: options.method ?? 'GET',
      headers: {
        Accept: 'application/json',
        'User-Agent': CARDOSO_MUSIC_USER_AGENT,
        ...(options.headers ?? {}),
      },
      ...(options.body ? { body: options.body } : {}),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) {
      return { ok: false, status: res.status, data: null, error: `HTTP ${res.status}` };
    }
    const data = (await res.json()) as T;
    return { ok: true, status: res.status, data };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      data: null,
      error: err instanceof Error ? err.message : 'Network error',
    };
  }
}

/**
 * Verifies a direct HTTPS audio URL responds cleanly to a byte-range GET
 * (HEAD is avoided because CDNs like Deezer and Audius frequently stall or reject HEAD).
 */
export async function probeAudioStreamGet(
  url: string,
  options: { timeoutMs?: number; headers?: Record<string, string> } = {}
): Promise<{ ok: boolean; finalUrl: string; contentType: string; status: number }> {
  try {
    const res = await fetch(url, {
      method: 'GET',
      redirect: 'follow',
      headers: {
        Range: 'bytes=0-1023',
        'User-Agent': CARDOSO_MUSIC_USER_AGENT,
        ...(options.headers ?? {}),
      },
      signal: AbortSignal.timeout(options.timeoutMs ?? 4500),
    });
    const contentType = (res.headers.get('content-type') ?? '').toLowerCase();
    const finalUrl = res.url || url;
    await res.body?.cancel().catch(() => undefined);

    const isBadPage =
      contentType.includes('text/html') || contentType.includes('application/json');
    const ok = (res.ok || res.status === 206) && !isBadPage;
    return { ok, finalUrl, contentType, status: res.status };
  } catch {
    return { ok: false, finalUrl: url, contentType: '', status: 0 };
  }
}

export class ProviderHealthTracker {
  private readonly id: MusicSourceKind;
  private readonly name: string;
  private readonly supportsPlayback: boolean;
  private lastCheckedAt: string | null = null;
  private lastError: string | null = null;
  private latencyMs: number | null = null;
  private consecutiveFailures = 0;
  private cooldownUntilMs = 0;

  constructor(id: MusicSourceKind, name: string, supportsPlayback: boolean) {
    this.id = id;
    this.name = name;
    this.supportsPlayback = supportsPlayback;
  }

  isInCooldown(): boolean {
    return Date.now() < this.cooldownUntilMs;
  }

  recordSuccess(latencyMs: number): void {
    this.lastCheckedAt = new Date().toISOString();
    this.lastError = null;
    this.latencyMs = latencyMs;
    this.consecutiveFailures = 0;
    this.cooldownUntilMs = 0;
  }

  recordFailure(error: string, latencyMs?: number): void {
    this.lastCheckedAt = new Date().toISOString();
    this.lastError = error;
    if (typeof latencyMs === 'number') this.latencyMs = latencyMs;
    this.consecutiveFailures += 1;

    // Exponential bounded cooldown (30s -> 60s -> 180s max) to avoid retrying dead providers endlessly
    if (this.consecutiveFailures >= 2) {
      const backoffSec = Math.min(180, 30 * 2 ** (this.consecutiveFailures - 2));
      this.cooldownUntilMs = Date.now() + backoffSec * 1000;
    }
  }

  snapshot(configured: boolean, note: string): ProviderHealthStatus {
    const inCooldown = this.isInCooldown();
    return {
      id: this.id,
      name: this.name,
      configured,
      healthy: configured && !inCooldown && this.consecutiveFailures < 3,
      supportsPlayback: this.supportsPlayback,
      lastCheckedAt: this.lastCheckedAt,
      lastError: this.lastError,
      latencyMs: this.latencyMs,
      cooldownUntil: inCooldown ? new Date(this.cooldownUntilMs).toISOString() : null,
      note,
    };
  }
}
