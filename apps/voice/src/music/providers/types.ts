export type MusicSourceKind =
  | 'youtube'
  | 'soundcloud'
  | 'audius'
  | 'itunes'
  | 'deezer'
  | 'jamendo'
  | 'archive'
  | 'radio'
  | 'quran'
  | 'direct';

export type MusicQueryLanguage = 'so' | 'en' | 'ar' | 'tr' | 'hi' | 'intl';

export type TrackAvailabilityStatus = 'full' | 'preview' | 'live' | 'metadata_only';

export type SearchIntentKind = 'direct_url' | 'radio_preset' | 'genre_mood' | 'specific_track';

export interface MusicSearchResult {
  id?: string;
  title: string;
  artist: string;
  album?: string;
  /** Playable HTTPS stream URL when available; empty/undefined if metadata-only */
  url: string;
  /** Canonical public webpage/source link (YouTube watch URL, iTunes, Deezer, Audius, Archive, etc.) */
  sourceUrl?: string;
  thumbnailUrl?: string;
  source: MusicSourceKind;
  providerLabel?: string;
  availability?: TrackAvailabilityStatus;
  unavailableReason?: string;
  durationSeconds?: number;
  isLiveStream?: boolean;
  relevanceScore?: number;
  /** Optional internal HTTP headers required by authorized APIs (never logged or displayed) */
  streamHeaders?: Record<string, string>;
  /** Fallback playable stream URLs if primary mirror fails */
  fallbackUrls?: string[];
}

export interface ProviderSearchContext {
  originalQuery: string;
  variants: string[];
  expandedQueries: string[];
  language: MusicQueryLanguage;
  intent: SearchIntentKind;
  limit: number;
  timeoutMs: number;
}

export interface ProviderHealthStatus {
  id: MusicSourceKind;
  name: string;
  configured: boolean;
  healthy: boolean;
  supportsPlayback: boolean;
  lastCheckedAt: string | null;
  lastError: string | null;
  latencyMs: number | null;
  cooldownUntil: string | null;
  note: string;
}

export interface MusicProviderAdapter {
  readonly id: MusicSourceKind;
  readonly name: string;
  readonly supportsPlayback: boolean;
  isConfigured(): boolean;
  search(ctx: ProviderSearchContext): Promise<MusicSearchResult[]>;
  checkHealth(): Promise<ProviderHealthStatus>;
}

export interface LyricsSearchResult {
  title: string;
  artist: string;
  album?: string;
  lyrics?: string;
  syncedLyrics?: string;
  sourceName: string;
  sourceUrl?: string;
  thumbnailUrl?: string;
  isExcerptOnly?: boolean;
  note?: string;
}
