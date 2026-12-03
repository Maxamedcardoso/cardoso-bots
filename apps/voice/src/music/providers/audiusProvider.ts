import {
  fetchJsonWithTimeout,
  probeAudioStreamGet,
  ProviderHealthTracker,
} from './providerUtils.js';
import type {
  MusicProviderAdapter,
  MusicSearchResult,
  ProviderHealthStatus,
  ProviderSearchContext,
} from './types.js';

interface AudiusNodesResponse {
  data?: string[];
}

interface AudiusTrackItem {
  id?: string;
  title?: string;
  duration?: number;
  permalink?: string;
  is_streamable?: boolean;
  is_available?: boolean;
  is_stream_gated?: boolean;
  is_delete?: boolean;
  is_unlisted?: boolean;
  access?: { stream?: boolean; download?: boolean };
  stream?: { url?: string; mirrors?: string[] } | null;
  artwork?: { '150x150'?: string; '480x480'?: string } | null;
  user?: { name?: string };
}

interface AudiusSearchResponse {
  data?: AudiusTrackItem[];
}

/**
 * Audius Decentralized Music API Adapter (Zero API Key Required).
 * Selects healthy discovery nodes dynamically, respects `access.stream` / `is_stream_gated`,
 * and verifies candidate stream URLs so 404/dead content nodes never break playback.
 */
export class AudiusMusicProvider implements MusicProviderAdapter {
  readonly id = 'audius' as const;
  readonly name = 'Audius';
  readonly supportsPlayback = true;
  private readonly health = new ProviderHealthTracker('audius', 'Audius', true);
  private cachedHosts: { hosts: string[]; expiresAt: number } | null = null;

  isConfigured(): boolean {
    return true;
  }

  private async getDiscoveryHosts(): Promise<string[]> {
    if (this.cachedHosts && Date.now() < this.cachedHosts.expiresAt) {
      return this.cachedHosts.hosts;
    }

    const defaults = ['https://api.audius.co', 'https://discoveryprovider.audius.co'];
    const res = await fetchJsonWithTimeout<AudiusNodesResponse>('https://api.audius.co', {
      timeoutMs: 3500,
    });
    const list = Array.isArray(res.data?.data)
      ? res.data.data.filter((h) => typeof h === 'string' && h.startsWith('https://'))
      : [];

    const hosts = Array.from(new Set([...list.slice(0, 3), ...defaults]));
    this.cachedHosts = { hosts, expiresAt: Date.now() + 10 * 60 * 1000 };
    return hosts;
  }

  private async searchHost(
    host: string,
    query: string,
    timeoutMs: number
  ): Promise<{ ok: boolean; items: AudiusTrackItem[] }> {
    const url = `${host}/v1/tracks/search?query=${encodeURIComponent(
      query
    )}&app_name=cardoso_bots`;
    const res = await fetchJsonWithTimeout<AudiusSearchResponse>(url, { timeoutMs });
    if (!res.ok || !res.data) return { ok: false, items: [] };
    return { ok: true, items: Array.isArray(res.data.data) ? res.data.data : [] };
  }

  async search(ctx: ProviderSearchContext): Promise<MusicSearchResult[]> {
    if (this.health.isInCooldown()) return [];

    const startedAt = Date.now();
    const hosts = await this.getDiscoveryHosts();

    let rawItems: AudiusTrackItem[] = [];
    let activeHost = hosts[0] ?? 'https://api.audius.co';
    let anyHostSucceeded = false;

    for (const host of hosts.slice(0, 2)) {
      const attempt = await this.searchHost(
        host,
        ctx.originalQuery,
        Math.min(ctx.timeoutMs, 5500)
      );
      if (attempt.ok) {
        anyHostSucceeded = true;
        activeHost = host;
        rawItems = attempt.items;
        break;
      }
    }

    // If original query returned 0 hits, try primary transliteration variant once
    if (anyHostSucceeded && rawItems.length === 0 && ctx.variants[1]) {
      const alt = await this.searchHost(
        activeHost,
        ctx.variants[1],
        Math.min(ctx.timeoutMs, 4500)
      );
      if (alt.ok) rawItems = alt.items;
    }

    if (!anyHostSucceeded) {
      this.health.recordFailure('Audius discovery nodes unreachable', Date.now() - startedAt);
      return [];
    }

    this.health.recordSuccess(Date.now() - startedAt);

    const eligible = rawItems
      .filter(
        (item) =>
          Boolean(item.id && item.title) &&
          item.is_streamable !== false &&
          item.is_available !== false &&
          !item.is_stream_gated &&
          !item.is_delete &&
          !item.is_unlisted &&
          item.access?.stream !== false
      )
      .slice(0, Math.min(ctx.limit + 2, 6));

    // Probe top stream candidates in parallel so dead 404 replica streams aren't presented as playable
    const resolved = await Promise.all(
      eligible.map(async (item): Promise<MusicSearchResult | null> => {
        const id = item.id!;
        const title = item.title!.trim().slice(0, 120);
        const artist = (item.user?.name?.trim() || 'Audius Artist').slice(0, 80);
        const permalink = item.permalink
          ? `https://audius.co${item.permalink.startsWith('/') ? '' : '/'}${item.permalink}`
          : undefined;
        const thumbnailUrl = item.artwork?.['480x480'] ?? item.artwork?.['150x150'];

        const candidates = Array.from(
          new Set(
            [
              item.stream?.url,
              ...(item.stream?.mirrors ?? []),
              `${activeHost}/v1/tracks/${encodeURIComponent(id)}/stream?app_name=cardoso_bots`,
            ].filter((u): u is string => typeof u === 'string' && u.startsWith('https://'))
          )
        );

        let workingUrl = '';
        const fallbacks: string[] = [];
        for (const cand of candidates.slice(0, 2)) {
          const probe = await probeAudioStreamGet(cand, { timeoutMs: 3200 });
          if (probe.ok) {
            if (!workingUrl) {
              workingUrl = probe.finalUrl;
            } else {
              fallbacks.push(probe.finalUrl);
            }
          }
        }

        if (!workingUrl) {
          // Return metadata-only if track exists on Audius but content node returned 404/offline
          if (!permalink) return null;
          return {
            id,
            title,
            artist,
            url: '',
            sourceUrl: permalink,
            thumbnailUrl,
            source: 'audius',
            providerLabel: 'Audius (Stream Node Unavailable)',
            availability: 'metadata_only',
            unavailableReason:
              'Audius content node returned unavailable/404 for this track stream right now.',
            durationSeconds: typeof item.duration === 'number' ? item.duration : undefined,
            isLiveStream: false,
          };
        }

        return {
          id,
          title,
          artist,
          url: workingUrl,
          fallbackUrls: fallbacks,
          sourceUrl: permalink ?? workingUrl,
          thumbnailUrl,
          source: 'audius',
          providerLabel: 'Audius',
          availability: 'full',
          durationSeconds: typeof item.duration === 'number' ? item.duration : undefined,
          isLiveStream: false,
        };
      })
    );

    return resolved.filter((r): r is MusicSearchResult => r !== null);
  }

  async checkHealth(): Promise<ProviderHealthStatus> {
    const startedAt = Date.now();
    const res = await fetchJsonWithTimeout<AudiusNodesResponse>('https://api.audius.co', {
      timeoutMs: 4500,
    });
    if (res.ok) {
      this.health.recordSuccess(Date.now() - startedAt);
      return this.health.snapshot(true, 'Audius discovery network reachable.');
    }
    this.health.recordFailure(res.error ?? 'Unreachable', Date.now() - startedAt);
    return this.health.snapshot(true, `Audius network error: ${res.error ?? 'unknown'}`);
  }
}
