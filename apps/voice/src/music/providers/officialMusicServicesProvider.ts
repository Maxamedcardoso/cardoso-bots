import { fetchJsonWithTimeout, ProviderHealthTracker } from './providerUtils.js';
import type {
  MusicProviderAdapter,
  MusicSearchResult,
  ProviderHealthStatus,
  ProviderSearchContext,
} from './types.js';

interface ItunesSearchResponse {
  results?: Array<{
    trackId?: number;
    trackName?: string;
    artistName?: string;
    collectionName?: string;
    artworkUrl100?: string;
    trackTimeMillis?: number;
    trackViewUrl?: string;
    previewUrl?: string;
    isStreamable?: boolean;
  }>;
}

interface DeezerSearchResponse {
  data?: Array<{
    id?: number;
    title?: string;
    duration?: number;
    preview?: string;
    link?: string;
    artist?: { name?: string };
    album?: { title?: string; cover_medium?: string; cover?: string };
  }>;
}

interface JamendoSearchResponse {
  headers?: { status?: string; error_message?: string };
  results?: Array<{
    id?: string;
    name?: string;
    duration?: number;
    artist_name?: string;
    album_name?: string;
    album_image?: string;
    image?: string;
    audio?: string;
    audiodownload?: string;
    shareurl?: string;
    audiodownload_allowed?: boolean;
  }>;
}

function upgradeItunesArtwork(url?: string): string | undefined {
  if (!url) return undefined;
  return url.replace(/100x100bb\.(jpg|png)$/i, '300x300bb.$1');
}

/**
 * Official Apple iTunes / Apple Music Search API Adapter (Zero API Key Required).
 * Returns rich multilingual metadata + official 30s HTTPS preview stream (audio-ssl.itunes.apple.com).
 */
export class ItunesMusicProvider implements MusicProviderAdapter {
  readonly id = 'itunes' as const;
  readonly name = 'Apple Music / iTunes';
  readonly supportsPlayback = true;
  private readonly health = new ProviderHealthTracker('itunes', 'Apple Music / iTunes', true);

  isConfigured(): boolean {
    return true;
  }

  private async queryTerm(term: string, limit: number, timeoutMs: number): Promise<MusicSearchResult[]> {
    const url = `https://itunes.apple.com/search?term=${encodeURIComponent(
      term
    )}&media=music&entity=song&limit=${Math.max(limit, 6)}`;
    const startedAt = Date.now();
    const res = await fetchJsonWithTimeout<ItunesSearchResponse>(url, { timeoutMs });
    if (!res.ok || !res.data) {
      this.health.recordFailure(res.error ?? 'iTunes Search error', Date.now() - startedAt);
      return [];
    }
    this.health.recordSuccess(Date.now() - startedAt);

    const out: MusicSearchResult[] = [];
    for (const item of res.data.results ?? []) {
      const previewUrl = item.previewUrl?.trim() ?? '';
      if (!item.trackName || !item.artistName) continue;
      const playable = previewUrl.startsWith('https://');
      out.push({
        id: item.trackId ? String(item.trackId) : undefined,
        title: item.trackName.trim().slice(0, 120),
        artist: item.artistName.trim().slice(0, 80),
        album: item.collectionName?.trim().slice(0, 100),
        url: playable ? previewUrl : '',
        sourceUrl: item.trackViewUrl?.trim(),
        thumbnailUrl: upgradeItunesArtwork(item.artworkUrl100),
        source: 'itunes',
        providerLabel: playable
          ? 'Apple Music / iTunes (30s Official Preview)'
          : 'Apple Music / iTunes (Metadata Only)',
        availability: playable ? 'preview' : 'metadata_only',
        unavailableReason: playable
          ? undefined
          : 'Apple Music only provides metadata without an authorized preview stream for this track.',
        durationSeconds:
          typeof item.trackTimeMillis === 'number' && item.trackTimeMillis > 0
            ? Math.round(item.trackTimeMillis / 1000)
            : undefined,
        isLiveStream: false,
      });
    }
    return out;
  }

  async search(ctx: ProviderSearchContext): Promise<MusicSearchResult[]> {
    if (this.health.isInCooldown()) return [];
    const queries = Array.from(
      new Set([
        ctx.originalQuery,
        ...(ctx.variants.slice(1, 2)),
        ...(ctx.intent === 'genre_mood' ? ctx.expandedQueries.slice(0, 2) : []),
      ])
    ).slice(0, 3);

    const batches = await Promise.all(
      queries.map((q) => this.queryTerm(q, Math.min(ctx.limit, 6), Math.min(ctx.timeoutMs, 8000)))
    );
    return batches.flat();
  }

  async checkHealth(): Promise<ProviderHealthStatus> {
    const startedAt = Date.now();
    const res = await fetchJsonWithTimeout<ItunesSearchResponse>(
      'https://itunes.apple.com/search?term=somali&media=music&entity=song&limit=1',
      { timeoutMs: 4500 }
    );
    if (res.ok) {
      this.health.recordSuccess(Date.now() - startedAt);
      return this.health.snapshot(true, 'Apple iTunes Search API online (zero key required).');
    }
    this.health.recordFailure(res.error ?? 'Unreachable', Date.now() - startedAt);
    return this.health.snapshot(true, `iTunes Search API error: ${res.error ?? 'unknown'}`);
  }
}

/**
 * Official Deezer Public Search API Adapter (Zero API Key Required).
 * Excellent coverage of Somali, Arabic, Turkish, Hindi, African & global music with 30s official MP3 previews.
 */
export class DeezerMusicProvider implements MusicProviderAdapter {
  readonly id = 'deezer' as const;
  readonly name = 'Deezer';
  readonly supportsPlayback = true;
  private readonly health = new ProviderHealthTracker('deezer', 'Deezer', true);

  isConfigured(): boolean {
    return true;
  }

  private async queryTerm(term: string, limit: number, timeoutMs: number): Promise<MusicSearchResult[]> {
    const url = `https://api.deezer.com/search?q=${encodeURIComponent(term)}&limit=${Math.max(
      limit,
      6
    )}`;
    const startedAt = Date.now();
    const res = await fetchJsonWithTimeout<DeezerSearchResponse>(url, { timeoutMs });
    if (!res.ok || !res.data) {
      this.health.recordFailure(res.error ?? 'Deezer Search error', Date.now() - startedAt);
      return [];
    }
    this.health.recordSuccess(Date.now() - startedAt);

    const out: MusicSearchResult[] = [];
    for (const item of res.data.data ?? []) {
      if (!item.title || !item.artist?.name) continue;
      const previewUrl = item.preview?.trim() ?? '';
      const playable = previewUrl.startsWith('https://');
      out.push({
        id: item.id ? String(item.id) : undefined,
        title: item.title.trim().slice(0, 120),
        artist: item.artist.name.trim().slice(0, 80),
        album: item.album?.title?.trim().slice(0, 100),
        url: playable ? previewUrl : '',
        sourceUrl: item.link?.trim(),
        thumbnailUrl: item.album?.cover_medium ?? item.album?.cover,
        source: 'deezer',
        providerLabel: playable
          ? 'Deezer (30s Official Preview)'
          : 'Deezer (Metadata Only)',
        availability: playable ? 'preview' : 'metadata_only',
        unavailableReason: playable
          ? undefined
          : 'Deezer does not expose an authorized preview stream for this track.',
        durationSeconds:
          typeof item.duration === 'number' && item.duration > 0 ? item.duration : undefined,
        isLiveStream: false,
      });
    }
    return out;
  }

  async search(ctx: ProviderSearchContext): Promise<MusicSearchResult[]> {
    if (this.health.isInCooldown()) return [];
    const queries = Array.from(
      new Set([
        ctx.originalQuery,
        ...(ctx.variants.slice(1, 2)),
        ...(ctx.intent === 'genre_mood' ? ctx.expandedQueries.slice(0, 2) : []),
      ])
    ).slice(0, 3);

    const batches = await Promise.all(
      queries.map((q) => this.queryTerm(q, Math.min(ctx.limit, 6), Math.min(ctx.timeoutMs, 8000)))
    );
    return batches.flat();
  }

  async checkHealth(): Promise<ProviderHealthStatus> {
    const startedAt = Date.now();
    const res = await fetchJsonWithTimeout<DeezerSearchResponse>(
      'https://api.deezer.com/search?q=somali&limit=1',
      { timeoutMs: 4500 }
    );
    if (res.ok) {
      this.health.recordSuccess(Date.now() - startedAt);
      return this.health.snapshot(true, 'Deezer Public Search API online (zero key required).');
    }
    this.health.recordFailure(res.error ?? 'Unreachable', Date.now() - startedAt);
    return this.health.snapshot(true, `Deezer Search API error: ${res.error ?? 'unknown'}`);
  }
}

/**
 * Official Jamendo Creative Commons Full-Track API Adapter (requires JAMENDO_CLIENT_ID in .env).
 */
export class JamendoMusicProvider implements MusicProviderAdapter {
  readonly id = 'jamendo' as const;
  readonly name = 'Jamendo Creative Commons';
  readonly supportsPlayback = true;
  private readonly explicitClientId?: string;
  private readonly health = new ProviderHealthTracker('jamendo', 'Jamendo Creative Commons', true);

  constructor(options: { clientId?: string } = {}) {
    this.explicitClientId = options.clientId;
  }

  private getClientId(): string {
    return (this.explicitClientId ?? process.env.JAMENDO_CLIENT_ID ?? '').trim();
  }

  isConfigured(): boolean {
    return Boolean(this.getClientId());
  }

  async search(ctx: ProviderSearchContext): Promise<MusicSearchResult[]> {
    const clientId = this.getClientId();
    if (!clientId || this.health.isInCooldown()) return [];

    const startedAt = Date.now();
    const url = `https://api.jamendo.com/v3.0/tracks/?client_id=${encodeURIComponent(
      clientId
    )}&format=json&limit=${Math.max(ctx.limit, 6)}&audioformat=mp32&search=${encodeURIComponent(
      ctx.originalQuery
    )}`;
    const res = await fetchJsonWithTimeout<JamendoSearchResponse>(url, {
      timeoutMs: Math.min(ctx.timeoutMs, 6000),
    });

    if (!res.ok || !res.data) {
      this.health.recordFailure(res.error ?? 'Jamendo API error', Date.now() - startedAt);
      return [];
    }
    this.health.recordSuccess(Date.now() - startedAt);

    const out: MusicSearchResult[] = [];
    for (const item of res.data.results ?? []) {
      const streamUrl = item.audio?.trim() ?? '';
      if (!item.name || !streamUrl.startsWith('https://')) continue;
      out.push({
        id: item.id,
        title: item.name.trim().slice(0, 120),
        artist: (item.artist_name?.trim() || 'Jamendo Artist').slice(0, 80),
        album: item.album_name?.trim().slice(0, 100),
        url: streamUrl,
        sourceUrl: item.shareurl?.trim(),
        thumbnailUrl: item.image ?? item.album_image,
        source: 'jamendo',
        providerLabel: 'Jamendo (Creative Commons Full Track)',
        availability: 'full',
        durationSeconds: typeof item.duration === 'number' ? item.duration : undefined,
        isLiveStream: false,
      });
    }
    return out;
  }

  async checkHealth(): Promise<ProviderHealthStatus> {
    if (!this.isConfigured()) {
      return this.health.snapshot(
        false,
        'Set JAMENDO_CLIENT_ID in .env to enable Jamendo full-length Creative Commons tracks.'
      );
    }
    const clientId = this.getClientId();
    const startedAt = Date.now();
    const res = await fetchJsonWithTimeout<JamendoSearchResponse>(
      `https://api.jamendo.com/v3.0/tracks/?client_id=${encodeURIComponent(
        clientId
      )}&format=json&limit=1&search=ambient`,
      { timeoutMs: 4500 }
    );
    if (res.ok) {
      this.health.recordSuccess(Date.now() - startedAt);
      return this.health.snapshot(true, 'Jamendo API online.');
    }
    this.health.recordFailure(res.error ?? 'Error', Date.now() - startedAt);
    return this.health.snapshot(true, `Jamendo API error: ${res.error ?? 'unknown'}`);
  }
}
