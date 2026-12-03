import { fetchJsonWithTimeout, ProviderHealthTracker } from './providerUtils.js';
import type {
  MusicProviderAdapter,
  MusicSearchResult,
  ProviderHealthStatus,
  ProviderSearchContext,
} from './types.js';

interface SoundCloudTokenResponse {
  access_token?: string;
  expires_in?: number;
}

interface SoundCloudTrackItem {
  id?: number;
  title?: string;
  duration?: number;
  permalink_url?: string;
  artwork_url?: string;
  streamable?: boolean;
  access?: 'playable' | 'preview' | 'blocked';
  user?: { username?: string };
}

interface SoundCloudStreamsResponse {
  hls_aac_160_url?: string;
  hls_aac_96_url?: string;
  http_mp3_128_url?: string;
  hls_mp3_128_url?: string;
  preview_mp3_128_url?: string;
}

/**
 * Official SoundCloud API Adapter using OAuth 2.1 Client Credentials.
 * Never scrapes web pages or extracts unauthorized client IDs.
 * Requires SOUNDCLOUD_CLIENT_ID and SOUNDCLOUD_CLIENT_SECRET in .env.
 */
export class SoundCloudAuthorizedProvider implements MusicProviderAdapter {
  readonly id = 'soundcloud' as const;
  readonly name = 'SoundCloud Official API';
  readonly supportsPlayback = true;
  private readonly explicitClientId?: string;
  private readonly explicitClientSecret?: string;
  private cachedToken: { token: string; expiresAtMs: number } | null = null;
  private readonly health = new ProviderHealthTracker('soundcloud', 'SoundCloud Official API', true);

  constructor(options: { clientId?: string; clientSecret?: string } = {}) {
    this.explicitClientId = options.clientId;
    this.explicitClientSecret = options.clientSecret;
  }

  private getCredentials(): { clientId: string; clientSecret: string } {
    return {
      clientId: (this.explicitClientId ?? process.env.SOUNDCLOUD_CLIENT_ID ?? '').trim(),
      clientSecret: (this.explicitClientSecret ?? process.env.SOUNDCLOUD_CLIENT_SECRET ?? '').trim(),
    };
  }

  isConfigured(): boolean {
    const { clientId, clientSecret } = this.getCredentials();
    return Boolean(clientId && clientSecret);
  }

  private async getAccessToken(timeoutMs = 5500): Promise<string | null> {
    if (this.cachedToken && Date.now() < this.cachedToken.expiresAtMs) {
      return this.cachedToken.token;
    }

    const { clientId, clientSecret } = this.getCredentials();
    if (!clientId || !clientSecret) return null;

    const basic = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
    const res = await fetchJsonWithTimeout<SoundCloudTokenResponse>(
      'https://secure.soundcloud.com/oauth/token',
      {
        method: 'POST',
        timeoutMs,
        headers: {
          Authorization: `Basic ${basic}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: 'grant_type=client_credentials',
      }
    );

    if (!res.ok || !res.data?.access_token) {
      this.health.recordFailure(res.error ?? 'SoundCloud OAuth token failed');
      return null;
    }

    const expiresInSec = Math.max(60, Number(res.data.expires_in ?? 3600));
    this.cachedToken = {
      token: res.data.access_token,
      expiresAtMs: Date.now() + (expiresInSec - 30) * 1000,
    };
    return this.cachedToken.token;
  }

  async search(ctx: ProviderSearchContext): Promise<MusicSearchResult[]> {
    if (!this.isConfigured() || this.health.isInCooldown()) return [];

    const startedAt = Date.now();
    const token = await this.getAccessToken(Math.min(ctx.timeoutMs, 5500));
    if (!token) return [];

    const url = `https://api.soundcloud.com/tracks?q=${encodeURIComponent(
      ctx.originalQuery
    )}&access=playable,preview&limit=${Math.max(ctx.limit, 6)}`;

    const res = await fetchJsonWithTimeout<SoundCloudTrackItem[]>(url, {
      timeoutMs: Math.min(ctx.timeoutMs, 6000),
      headers: {
        Authorization: `OAuth ${token}`,
      },
    });

    if (!res.ok || !Array.isArray(res.data)) {
      this.health.recordFailure(res.error ?? 'SoundCloud search failed', Date.now() - startedAt);
      return [];
    }

    const candidates = res.data.slice(0, ctx.limit);
    const out: MusicSearchResult[] = [];

    await Promise.all(
      candidates.map(async (track) => {
        if (!track.id || !track.title) return;
        const artist = (track.user?.username?.trim() || 'SoundCloud Artist').slice(0, 80);
        const thumbnailUrl = track.artwork_url
          ? track.artwork_url.replace('-large.', '-t300x300.')
          : undefined;

        if (track.access === 'blocked' || track.streamable === false) {
          out.push({
            id: String(track.id),
            title: track.title.trim().slice(0, 120),
            artist,
            url: '',
            sourceUrl: track.permalink_url,
            thumbnailUrl,
            source: 'soundcloud',
            providerLabel: 'SoundCloud (Metadata Only)',
            availability: 'metadata_only',
            unavailableReason:
              'Track owner or SoundCloud API licensing restricts external playback for this track.',
            durationSeconds:
              typeof track.duration === 'number' ? Math.round(track.duration / 1000) : undefined,
            isLiveStream: false,
          });
          return;
        }

        const streamsRes = await fetchJsonWithTimeout<SoundCloudStreamsResponse>(
          `https://api.soundcloud.com/tracks/${track.id}/streams`,
          {
            timeoutMs: 4000,
            headers: { Authorization: `OAuth ${token}` },
          }
        );

        const streams = streamsRes.data;
        const playableUrl =
          streams?.hls_aac_160_url ??
          streams?.hls_aac_96_url ??
          streams?.http_mp3_128_url ??
          streams?.hls_mp3_128_url ??
          streams?.preview_mp3_128_url ??
          '';

        const isPreviewOnly =
          track.access === 'preview' ||
          (!streams?.hls_aac_160_url &&
            !streams?.hls_aac_96_url &&
            !streams?.http_mp3_128_url &&
            Boolean(streams?.preview_mp3_128_url));

        if (!playableUrl.startsWith('https://')) {
          out.push({
            id: String(track.id),
            title: track.title.trim().slice(0, 120),
            artist,
            url: '',
            sourceUrl: track.permalink_url,
            thumbnailUrl,
            source: 'soundcloud',
            providerLabel: 'SoundCloud (Metadata Only)',
            availability: 'metadata_only',
            unavailableReason: 'No authorized SoundCloud stream endpoint returned for this track.',
            durationSeconds:
              typeof track.duration === 'number' ? Math.round(track.duration / 1000) : undefined,
            isLiveStream: false,
          });
          return;
        }

        out.push({
          id: String(track.id),
          title: track.title.trim().slice(0, 120),
          artist,
          url: playableUrl,
          sourceUrl: track.permalink_url,
          thumbnailUrl,
          source: 'soundcloud',
          providerLabel: isPreviewOnly ? 'SoundCloud (30s Preview)' : 'SoundCloud Official API',
          availability: isPreviewOnly ? 'preview' : 'full',
          durationSeconds:
            typeof track.duration === 'number' ? Math.round(track.duration / 1000) : undefined,
          isLiveStream: false,
          streamHeaders: {
            Authorization: `OAuth ${token}`,
          },
        });
      })
    );

    this.health.recordSuccess(Date.now() - startedAt);
    return out;
  }

  async checkHealth(): Promise<ProviderHealthStatus> {
    if (!this.isConfigured()) {
      return this.health.snapshot(
        false,
        'Set SOUNDCLOUD_CLIENT_ID and SOUNDCLOUD_CLIENT_SECRET in .env to enable SoundCloud OAuth playback.'
      );
    }
    const startedAt = Date.now();
    const token = await this.getAccessToken(5000);
    if (token) {
      this.health.recordSuccess(Date.now() - startedAt);
      return this.health.snapshot(true, 'SoundCloud Official API OAuth token active.');
    }
    return this.health.snapshot(true, 'SoundCloud OAuth token exchange failed.');
  }
}
