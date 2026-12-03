import {
  validateAuthorizedAudioSource,
  type MusicSourceKind,
} from './musicQueueManager.js';
import { InternetArchiveMusicProvider } from './providers/archiveProvider.js';
import { AudiusMusicProvider } from './providers/audiusProvider.js';
import { searchAuthorizedLyrics } from './providers/lyricsProvider.js';
import {
  DeezerMusicProvider,
  ItunesMusicProvider,
  JamendoMusicProvider,
} from './providers/officialMusicServicesProvider.js';
import { probeAudioStreamGet } from './providers/providerUtils.js';
import { RadioBrowserMusicProvider } from './providers/radioBrowserProvider.js';
import { SoundCloudAuthorizedProvider } from './providers/soundcloudProvider.js';
import type {
  LyricsSearchResult,
  MusicProviderAdapter,
  MusicQueryLanguage,
  MusicSearchResult,
  ProviderHealthStatus,
  SearchIntentKind,
} from './providers/types.js';
import { YouTubeDataApiProvider } from './providers/youtubeProvider.js';
import { buildSearchPlan, deduplicateAndRankResults } from './smartSearch.js';

export type {
  LyricsSearchResult,
  MusicProviderAdapter,
  MusicQueryLanguage,
  MusicSearchResult,
  ProviderHealthStatus,
  SearchIntentKind,
  TrackAvailabilityStatus,
} from './providers/types.js';

export type RadioPresetKey = 'quran' | 'somali' | 'lofi' | 'chill' | 'pop' | 'jazz';

export const RADIO_PRESETS: Record<RadioPresetKey, MusicSearchResult> = {
  quran: {
    title: 'Quran Radio — Abdulbasit Abdulsamad (24/7 Live)',
    artist: 'MP3Islam Live',
    url: 'https://radio.mp3islam.com/listen/abdulbasit/radio.mp3',
    sourceUrl: 'https://radio.mp3islam.com/listen/abdulbasit/radio.mp3',
    source: 'radio',
    providerLabel: 'Live Radio (24/7)',
    availability: 'live',
    isLiveStream: true,
  },
  somali: {
    title: 'Quran Translation in Somali (24/7 Live)',
    artist: 'Somali Audio Radio',
    url: 'https://serverkw.quran-uni.com:8020/;',
    sourceUrl: 'https://serverkw.quran-uni.com:8020/;',
    source: 'radio',
    providerLabel: 'Live Radio (24/7)',
    availability: 'live',
    isLiveStream: true,
  },
  lofi: {
    title: 'LITT Live — Lo-Fi & Chill Instrumental Beats (24/7)',
    artist: 'LITT Live Lo-Fi',
    url: 'https://das-sa39.cdnstream1.com/5582_128',
    sourceUrl: 'https://das-sa39.cdnstream1.com/5582_128',
    source: 'radio',
    providerLabel: 'Live Radio (24/7)',
    availability: 'live',
    isLiveStream: true,
  },
  chill: {
    title: 'SomaFM Groove Salad — Ambient & Downtempo Beats (24/7)',
    artist: 'SomaFM',
    url: 'https://ice1.somafm.com/groovesalad-128-mp3',
    sourceUrl: 'https://somafm.com/groovesalad/',
    source: 'radio',
    providerLabel: 'SomaFM Live Radio',
    availability: 'live',
    isLiveStream: true,
  },
  pop: {
    title: 'Radio Paradise — Main Mix HD (Commercial-Free 24/7)',
    artist: 'Radio Paradise',
    url: 'https://stream.radioparadise.com/aac-128',
    sourceUrl: 'https://radioparadise.com/',
    source: 'radio',
    providerLabel: 'Radio Paradise HD',
    availability: 'live',
    isLiveStream: true,
  },
  jazz: {
    title: 'SomaFM Sonic Universe — Nu-Jazz & Soulful Beats (24/7)',
    artist: 'SomaFM',
    url: 'https://ice2.somafm.com/sonicuniverse-128-mp3',
    sourceUrl: 'https://somafm.com/sonicuniverse/',
    source: 'radio',
    providerLabel: 'SomaFM Live Radio',
    availability: 'live',
    isLiveStream: true,
  },
};

export function formatDuration(seconds?: number, isLiveStream?: boolean): string {
  if (isLiveStream) return 'LIVE';
  if (!seconds || !Number.isFinite(seconds) || seconds <= 0) return 'Stream';
  const total = Math.floor(seconds);
  const hours = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hours > 0) {
    return `${hours}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export class MusicPlaybackUnavailableError extends Error {
  readonly match: MusicSearchResult;
  readonly alternatives: MusicSearchResult[];

  constructor(match: MusicSearchResult, alternatives: MusicSearchResult[] = []) {
    super(
      match.unavailableReason ??
        `Playback is unavailable for "${match.title}" from ${match.providerLabel ?? match.source}.`
    );
    this.name = 'MusicPlaybackUnavailableError';
    this.match = match;
    this.alternatives = alternatives;
  }
}

export interface UniversalSearchResponse {
  query: string;
  language: MusicQueryLanguage;
  intent: SearchIntentKind;
  variantsUsed: string[];
  providersQueried: MusicSourceKind[];
  results: MusicSearchResult[];
  playableMatch: MusicSearchResult | null;
  metadataOnlyMatch: MusicSearchResult | null;
}

export function createDefaultMusicProviders(): MusicProviderAdapter[] {
  return [
    new YouTubeDataApiProvider(),
    new ItunesMusicProvider(),
    new DeezerMusicProvider(),
    new JamendoMusicProvider(),
    new SoundCloudAuthorizedProvider(),
    new AudiusMusicProvider(),
    new InternetArchiveMusicProvider(),
    new RadioBrowserMusicProvider(),
  ];
}

export class UniversalMusicSearchEngine {
  private readonly providers: MusicProviderAdapter[];

  constructor(providers: MusicProviderAdapter[] = createDefaultMusicProviders()) {
    this.providers = providers;
  }

  async getProviderHealth(): Promise<ProviderHealthStatus[]> {
    return Promise.all(this.providers.map((p) => p.checkHealth()));
  }

  async search(
    rawQuery: string,
    options: { limit?: number; timeoutMs?: number; includeMetadataOnly?: boolean } = {}
  ): Promise<UniversalSearchResponse> {
    const query = rawQuery.normalize('NFC').trim();
    const limit = Math.max(1, Math.min(15, options.limit ?? 6));
    const timeoutMs = options.timeoutMs ?? 10_000;
    const includeMetadataOnly = options.includeMetadataOnly !== false;

    if (!query) {
      return {
        query: '',
        language: 'en',
        intent: 'specific_track',
        variantsUsed: [],
        providersQueried: [],
        results: [],
        playableMatch: null,
        metadataOnlyMatch: null,
      };
    }

    const plan = buildSearchPlan(query, { limit: Math.max(limit * 2, 10), timeoutMs });
    const configuredProviders = this.providers.filter((p) => p.isConfigured());

    const providerTimeoutMs = Math.max(timeoutMs, 10_000);
    const providerResults = await Promise.all(
      configuredProviders.map(async (provider) => {
        let timer: NodeJS.Timeout | null = null;
        try {
          return await Promise.race([
            provider.search(plan),
            new Promise<MusicSearchResult[]>((resolve) => {
              timer = setTimeout(() => resolve([]), providerTimeoutMs);
              timer.unref?.();
            }),
          ]);
        } catch {
          return [];
        } finally {
          if (timer) clearTimeout(timer);
        }
      })
    );

    const combined = providerResults.flat();
    let ranked = deduplicateAndRankResults(plan, combined, Math.max(limit * 2, 10));

    if (!includeMetadataOnly) {
      ranked = ranked.filter((r) => r.availability !== 'metadata_only' && Boolean(r.url));
    }

    const capped = ranked.slice(0, limit);
    const playableMatch =
      capped.find((r) => r.availability !== 'metadata_only' && Boolean(r.url)) ?? null;
    const metadataOnlyMatch =
      capped.find((r) => r.availability === 'metadata_only') ?? null;

    return {
      query,
      language: plan.language,
      intent: plan.intent,
      variantsUsed: plan.variants,
      providersQueried: configuredProviders.map((p) => p.id),
      results: capped,
      playableMatch,
      metadataOnlyMatch,
    };
  }
}

const defaultSearchEngine = new UniversalMusicSearchEngine();

export async function getMusicProvidersHealth(): Promise<ProviderHealthStatus[]> {
  return defaultSearchEngine.getProviderHealth();
}

export async function searchMusicEngine(
  rawQuery: string,
  options: { limit?: number; timeoutMs?: number; includeMetadataOnly?: boolean } = {}
): Promise<UniversalSearchResponse> {
  return defaultSearchEngine.search(rawQuery, options);
}

/**
 * Checks whether an unknown public HTTPS URL serves a real audio MIME type
 * (e.g. direct Icecast/Shoutcast or CDN stream without a file extension).
 */
export async function probeHttpsAudioStream(rawUrl: string): Promise<boolean> {
  const preCheck = validateAuthorizedAudioSource(rawUrl, [], { trustedVerifiedStream: true });
  if (!preCheck.allowed || !preCheck.normalizedUrl) return false;

  const probe = await probeAudioStreamGet(preCheck.normalizedUrl, { timeoutMs: 4500 });
  if (!probe.ok) return false;

  const ct = probe.contentType;
  if (!ct) return true;
  return (
    ct.startsWith('audio/') ||
    ct.includes('ogg') ||
    ct.includes('mpegurl') ||
    ct.includes('aac') ||
    ct.includes('mp4') ||
    ct.includes('octet-stream')
  );
}

/**
 * Searches authorized music providers and returns directly playable audio results
 * (used by `/music search`, `!search`, and the Web Audio Studio).
 */
export async function searchAuthorizedMusic(
  rawQuery: string,
  limit = 5
): Promise<MusicSearchResult[]> {
  const res = await defaultSearchEngine.search(rawQuery, {
    limit,
    includeMetadataOnly: false,
  });
  return res.results;
}

/**
 * Resolves either a direct HTTPS audio URL OR a multilingual search query (song/artist/mood/radio)
 * into a validated, immediately playable MusicSearchResult.
 * Throws MusicPlaybackUnavailableError when only metadata-only results exist (e.g. YouTube watch link).
 */
export async function resolveMusicInput(
  rawInput: string,
  extraAllowedHosts: string[] = []
): Promise<{
  result: MusicSearchResult;
  trustedVerifiedStream: boolean;
  alternatives?: MusicSearchResult[];
}> {
  const input = rawInput.normalize('NFC').trim();
  if (!input) {
    throw new Error('Please type a song name, artist, radio station, or authorized HTTPS audio URL.');
  }

  const looksLikeUrl = /^https?:\/\//i.test(input);
  if (looksLikeUrl) {
    const strict = validateAuthorizedAudioSource(input, extraAllowedHosts);
    if (strict.allowed && strict.normalizedUrl && strict.host) {
      const name = decodeURIComponent(
        new URL(strict.normalizedUrl).pathname.split('/').pop() || strict.host
      );
      return {
        result: {
          title: name || strict.host,
          artist: strict.host,
          url: strict.normalizedUrl,
          sourceUrl: strict.normalizedUrl,
          source: 'direct',
          providerLabel: 'Direct Authorized Audio',
          availability: 'full',
        },
        trustedVerifiedStream: false,
      };
    }

    if (
      strict.reason &&
      (strict.reason.includes('copyright') ||
        strict.reason.includes('Private') ||
        strict.reason.includes('HTTPS'))
    ) {
      throw new Error(strict.reason);
    }

    const isRealAudio = await probeHttpsAudioStream(input);
    if (!isRealAudio) {
      throw new Error(
        strict.reason ??
          'That URL does not appear to be a direct authorized audio stream. Try searching by song or artist name instead!'
      );
    }

    const parsed = new URL(input);
    return {
      result: {
        title:
          decodeURIComponent(parsed.pathname.split('/').pop() || parsed.hostname) || parsed.hostname,
        artist: parsed.hostname,
        url: parsed.toString(),
        sourceUrl: parsed.toString(),
        source: 'radio',
        providerLabel: 'Live Stream',
        availability: 'live',
        isLiveStream: true,
      },
      trustedVerifiedStream: true,
    };
  }

  const presetKey = input.toLowerCase() as RadioPresetKey;
  if (presetKey in RADIO_PRESETS) {
    return {
      result: RADIO_PRESETS[presetKey],
      trustedVerifiedStream: true,
    };
  }

  const searchRes = await defaultSearchEngine.search(input, {
    limit: 6,
    includeMetadataOnly: true,
  });

  if (searchRes.playableMatch) {
    return {
      result: searchRes.playableMatch,
      trustedVerifiedStream: true,
      alternatives: searchRes.results,
    };
  }

  if (searchRes.metadataOnlyMatch) {
    throw new MusicPlaybackUnavailableError(
      searchRes.metadataOnlyMatch,
      searchRes.results
    );
  }

  throw new Error(
    `No matching authorized tracks or radio streams found for "${input}". Try checking the spelling, searching another song/artist, or using \`!search ${input}\` / \`/music radio\`.`
  );
}

export async function searchMusicLyrics(
  rawQuery: string,
  hints: { artist?: string; title?: string; geniusToken?: string } = {}
): Promise<LyricsSearchResult | null> {
  const query = rawQuery.normalize('NFC').trim();
  if (!query) return null;

  // If no artist/title hint yet, check official catalog metadata (iTunes/Deezer/YouTube) first
  let resolvedHints = { ...hints };
  if (!resolvedHints.artist || !resolvedHints.title) {
    try {
      const searchRes = await defaultSearchEngine.search(query, {
        limit: 5,
        timeoutMs: 6500,
        includeMetadataOnly: true,
      });
      const official = searchRes.results.find(
        (r) => r.source === 'itunes' || r.source === 'deezer' || r.source === 'youtube'
      );
      if (official) {
        resolvedHints = {
          ...resolvedHints,
          artist: resolvedHints.artist ?? official.artist,
          title: resolvedHints.title ?? official.title,
        };
      }
    } catch {
      // ignore enrichment error and proceed with raw query
    }
  }

  return searchAuthorizedLyrics(query, resolvedHints);
}
