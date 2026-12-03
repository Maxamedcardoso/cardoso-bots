import { fetchJsonWithTimeout, ProviderHealthTracker } from './providerUtils.js';
import type {
  MusicProviderAdapter,
  MusicSearchResult,
  ProviderHealthStatus,
  ProviderSearchContext,
} from './types.js';

interface YouTubeSnippet {
  title?: string;
  channelTitle?: string;
  liveBroadcastContent?: string;
  thumbnails?: {
    high?: { url?: string };
    medium?: { url?: string };
    default?: { url?: string };
  };
}

interface YouTubeSearchResponse {
  items?: Array<{
    id?: { videoId?: string };
    snippet?: YouTubeSnippet;
  }>;
  error?: { message?: string };
}

interface YouTubeVideosResponse {
  items?: Array<{
    id?: string;
    contentDetails?: { duration?: string };
    status?: { embeddable?: boolean; privacyStatus?: string };
    snippet?: YouTubeSnippet;
  }>;
}

export function parseIso8601DurationSeconds(iso?: string): number | undefined {
  if (!iso) return undefined;
  const match = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/i.exec(iso.trim());
  if (!match) return undefined;
  const hours = Number(match[1] ?? 0);
  const mins = Number(match[2] ?? 0);
  const secs = Number(match[3] ?? 0);
  const total = hours * 3600 + mins * 60 + secs;
  return total > 0 ? total : undefined;
}

function decodeHtmlEntities(text: string): string {
  return text
    .replaceAll('&amp;', '&')
    .replaceAll('&quot;', '"')
    .replaceAll('&#39;', "'")
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>');
}

/**
 * Official YouTube Data API v3 Search & Metadata Provider.
 * Strictly respects YouTube Terms of Service: provides authoritative metadata,
 * thumbnails, durations, and official watch URLs ONLY (never extracts or rips streams).
 */
export class YouTubeDataApiProvider implements MusicProviderAdapter {
  readonly id = 'youtube' as const;
  readonly name = 'YouTube Data API v3';
  readonly supportsPlayback = false;
  private readonly explicitApiKey?: string;
  private readonly health = new ProviderHealthTracker(
    'youtube',
    'YouTube Data API v3',
    false
  );

  constructor(options: { apiKey?: string } = {}) {
    this.explicitApiKey = options.apiKey;
  }

  private getApiKey(): string {
    return (this.explicitApiKey ?? process.env.YOUTUBE_API_KEY ?? '').trim();
  }

  isConfigured(): boolean {
    return Boolean(this.getApiKey());
  }

  async search(ctx: ProviderSearchContext): Promise<MusicSearchResult[]> {
    const apiKey = this.getApiKey();
    if (!apiKey || this.health.isInCooldown()) return [];

    const query = ctx.originalQuery;
    const maxResults = Math.max(3, Math.min(8, ctx.limit));
    const startedAt = Date.now();

    const searchUrl = new URL('https://www.googleapis.com/youtube/v3/search');
    searchUrl.searchParams.set('part', 'snippet');
    searchUrl.searchParams.set('type', 'video');
    searchUrl.searchParams.set('videoCategoryId', '10');
    searchUrl.searchParams.set('maxResults', String(maxResults));
    searchUrl.searchParams.set('q', query);
    searchUrl.searchParams.set('key', apiKey);

    let searchRes = await fetchJsonWithTimeout<YouTubeSearchResponse>(searchUrl.toString(), {
      timeoutMs: Math.min(ctx.timeoutMs, 6500),
    });

    // Retry once without videoCategoryId=10 if regional/Somali music wasn't tagged category 10
    if (searchRes.ok && (!searchRes.data?.items || searchRes.data.items.length === 0)) {
      searchUrl.searchParams.delete('videoCategoryId');
      searchRes = await fetchJsonWithTimeout<YouTubeSearchResponse>(searchUrl.toString(), {
        timeoutMs: Math.min(ctx.timeoutMs, 6500),
      });
    }

    if (!searchRes.ok || !searchRes.data) {
      this.health.recordFailure(searchRes.error ?? 'YouTube Data API request failed', Date.now() - startedAt);
      return [];
    }

    const items = searchRes.data.items ?? [];
    const videoIds = items
      .map((i) => i.id?.videoId)
      .filter((id): id is string => Boolean(id));

    if (videoIds.length === 0) {
      this.health.recordSuccess(Date.now() - startedAt);
      return [];
    }

    const detailsUrl = new URL('https://www.googleapis.com/youtube/v3/videos');
    detailsUrl.searchParams.set('part', 'contentDetails,snippet,status');
    detailsUrl.searchParams.set('id', videoIds.join(','));
    detailsUrl.searchParams.set('key', apiKey);

    const detailsRes = await fetchJsonWithTimeout<YouTubeVideosResponse>(detailsUrl.toString(), {
      timeoutMs: Math.min(ctx.timeoutMs, 5500),
    });

    const detailsMap = new Map(
      (detailsRes.data?.items ?? []).map((v) => [v.id ?? '', v])
    );

    this.health.recordSuccess(Date.now() - startedAt);

    const out: MusicSearchResult[] = [];
    for (const item of items) {
      const videoId = item.id?.videoId;
      if (!videoId) continue;
      const detail = detailsMap.get(videoId);
      const snippet = detail?.snippet ?? item.snippet;
      const title = decodeHtmlEntities(snippet?.title?.trim() || 'YouTube Video').slice(0, 120);
      const artist = decodeHtmlEntities(snippet?.channelTitle?.trim() || 'YouTube Channel').slice(0, 80);
      const thumb =
        snippet?.thumbnails?.high?.url ??
        snippet?.thumbnails?.medium?.url ??
        snippet?.thumbnails?.default?.url;
      const isLive = snippet?.liveBroadcastContent === 'live';
      const durationSeconds = isLive
        ? undefined
        : parseIso8601DurationSeconds(detail?.contentDetails?.duration);
      const watchUrl = `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`;

      out.push({
        id: videoId,
        title,
        artist,
        url: '',
        sourceUrl: watchUrl,
        thumbnailUrl: thumb,
        source: 'youtube',
        providerLabel: 'YouTube Data API v3 (Metadata Only)',
        availability: 'metadata_only',
        unavailableReason:
          'YouTube Data API v3 provides search metadata and official watch link only; direct audio extraction is disabled to respect YouTube Terms of Service.',
        durationSeconds,
        isLiveStream: isLive,
      });
    }

    return out;
  }

  async checkHealth(): Promise<ProviderHealthStatus> {
    if (!this.isConfigured()) {
      return this.health.snapshot(
        false,
        'Set YOUTUBE_API_KEY in .env to enable YouTube Data API v3 metadata search.'
      );
    }
    const apiKey = this.getApiKey();
    const startedAt = Date.now();
    const res = await fetchJsonWithTimeout<YouTubeSearchResponse>(
      `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&maxResults=1&q=music&key=${encodeURIComponent(
        apiKey
      )}`,
      { timeoutMs: 5000 }
    );
    if (res.ok) {
      this.health.recordSuccess(Date.now() - startedAt);
      return this.health.snapshot(true, 'YouTube Data API v3 reachable (metadata & watch links only).');
    }
    this.health.recordFailure(res.error ?? 'Check failed', Date.now() - startedAt);
    return this.health.snapshot(true, `YouTube Data API error: ${res.error ?? 'unknown'}`);
  }
}
