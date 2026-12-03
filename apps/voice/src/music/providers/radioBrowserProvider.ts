import { validateAuthorizedAudioSource } from '../musicQueueManager.js';
import { fetchJsonWithTimeout, ProviderHealthTracker } from './providerUtils.js';
import type {
  MusicProviderAdapter,
  MusicSearchResult,
  ProviderHealthStatus,
  ProviderSearchContext,
} from './types.js';

interface RadioBrowserStation {
  stationuuid?: string;
  name?: string;
  country?: string;
  language?: string;
  tags?: string;
  url_resolved?: string;
  homepage?: string;
  favicon?: string;
  bitrate?: number;
}

const RADIO_BROWSER_MIRRORS = [
  'https://all.api.radio-browser.info',
  'https://de1.api.radio-browser.info',
  'https://fi1.api.radio-browser.info',
  'https://at1.api.radio-browser.info',
];

const LANGUAGE_TO_RADIO_TAG: Record<string, string> = {
  so: 'somali',
  ar: 'arabic',
  tr: 'turkish',
  hi: 'hindi',
};

/**
 * Radio Browser Open Live Radio Directory Adapter (Zero API Key Required).
 * Searches across station names AND cultural tags/languages (Somali, Arabic, Turkish, Hindi, etc.)
 * with multi-mirror automatic failover.
 */
export class RadioBrowserMusicProvider implements MusicProviderAdapter {
  readonly id = 'radio' as const;
  readonly name = 'Live Radio (Radio Browser)';
  readonly supportsPlayback = true;
  private readonly health = new ProviderHealthTracker('radio', 'Live Radio (Radio Browser)', true);

  isConfigured(): boolean {
    return true;
  }

  private async queryMirrorPath(
    pathAndQuery: string,
    timeoutMs: number
  ): Promise<RadioBrowserStation[] | null> {
    for (const host of RADIO_BROWSER_MIRRORS) {
      const res = await fetchJsonWithTimeout<RadioBrowserStation[]>(`${host}${pathAndQuery}`, {
        timeoutMs,
      });
      if (res.ok && Array.isArray(res.data)) {
        return res.data;
      }
    }
    return null;
  }

  private mapStations(stations: RadioBrowserStation[], limit: number): MusicSearchResult[] {
    const out: MusicSearchResult[] = [];
    const seenUrls = new Set<string>();
    for (const st of stations) {
      const streamUrl = st.url_resolved?.trim() ?? '';
      if (!streamUrl.startsWith('https://') || seenUrls.has(streamUrl)) continue;
      const safety = validateAuthorizedAudioSource(streamUrl, [], {
        trustedVerifiedStream: true,
      });
      if (!safety.allowed || !safety.normalizedUrl) continue;
      seenUrls.add(safety.normalizedUrl);

      const country = st.country?.trim();
      const lang = st.language?.trim();
      const artistParts = ['Live Radio', country, lang].filter(Boolean);
      const thumb = st.favicon?.trim();
      const homepage = st.homepage?.trim();

      out.push({
        id: st.stationuuid,
        title: (st.name?.trim() || 'Live Radio Stream').slice(0, 120),
        artist: artistParts.join(' · ').slice(0, 80),
        url: safety.normalizedUrl,
        sourceUrl: homepage && homepage.startsWith('https://') ? homepage : safety.normalizedUrl,
        thumbnailUrl: thumb && thumb.startsWith('https://') ? thumb : undefined,
        source: 'radio',
        providerLabel: 'Live Radio (Radio Browser)',
        availability: 'live',
        isLiveStream: true,
      });
      if (out.length >= limit) break;
    }
    return out;
  }

  async search(ctx: ProviderSearchContext): Promise<MusicSearchResult[]> {
    if (this.health.isInCooldown()) return [];

    const startedAt = Date.now();
    const timeoutMs = Math.min(ctx.timeoutMs, 5000);
    const limit = Math.max(ctx.limit * 2, 8);

    const queries: Promise<RadioBrowserStation[] | null>[] = [
      this.queryMirrorPath(
        `/json/stations/search?name=${encodeURIComponent(
          ctx.originalQuery
        )}&hidebroken=true&order=clickcount&reverse=true&limit=${limit}`,
        timeoutMs
      ),
    ];

    const lower = ctx.originalQuery.toLowerCase();
    const tagCandidate =
      LANGUAGE_TO_RADIO_TAG[ctx.language] ??
      (lower.includes('african') || lower.includes('afrobeats') ? 'african' : undefined);

    if (ctx.intent === 'genre_mood' || ctx.intent === 'radio_preset') {
      if (tagCandidate) {
        queries.push(
          this.queryMirrorPath(
            `/json/stations/bytag/${encodeURIComponent(
              tagCandidate
            )}?hidebroken=true&order=clickcount&reverse=true&limit=${limit}`,
            timeoutMs
          )
        );
      }
      if (ctx.language === 'so' || lower.includes('somali')) {
        queries.push(
          this.queryMirrorPath(
            `/json/stations/bycountrycodeexact/SO?hidebroken=true&order=clickcount&reverse=true&limit=${limit}`,
            timeoutMs
          )
        );
      }
    }

    const batches = await Promise.all(queries);
    const allStations = batches.flatMap((b) => b ?? []);
    if (batches.every((b) => b === null)) {
      this.health.recordFailure('All Radio Browser mirrors failed', Date.now() - startedAt);
      return [];
    }

    this.health.recordSuccess(Date.now() - startedAt);
    return this.mapStations(allStations, Math.max(ctx.limit, 6));
  }

  async checkHealth(): Promise<ProviderHealthStatus> {
    const startedAt = Date.now();
    const stations = await this.queryMirrorPath(
      '/json/stations/bytag/somali?hidebroken=true&limit=1',
      4500
    );
    if (stations !== null) {
      this.health.recordSuccess(Date.now() - startedAt);
      return this.health.snapshot(true, 'Radio Browser directory online.');
    }
    this.health.recordFailure('Radio Browser mirrors unreachable', Date.now() - startedAt);
    return this.health.snapshot(true, 'Radio Browser mirrors currently unreachable.');
  }
}
