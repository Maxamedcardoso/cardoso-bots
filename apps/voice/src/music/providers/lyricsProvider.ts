import { fetchJsonWithTimeout } from './providerUtils.js';
import type { LyricsSearchResult } from './types.js';

interface LrclibTrack {
  trackName?: string;
  artistName?: string;
  albumName?: string;
  plainLyrics?: string;
  syncedLyrics?: string;
}

interface LyricsOvhResponse {
  lyrics?: string;
}

interface GeniusSearchResponse {
  response?: {
    hits?: Array<{
      result?: {
        title?: string;
        full_title?: string;
        url?: string;
        song_art_image_thumbnail_url?: string;
        primary_artist?: { name?: string };
      };
    }>;
  };
}

function splitArtistTitle(query: string): { artist?: string; title?: string } {
  const sep = /\s[-–—]\s/.exec(query);
  if (sep && sep.index > 0) {
    return {
      artist: query.slice(0, sep.index).trim(),
      title: query.slice(sep.index + sep[0].length).trim(),
    };
  }
  return {};
}

/**
 * Searches authorized open lyrics sources (LRCLIB, Lyrics.ovh, and optional Genius API).
 * Never scrapes HTML pages; falls back cleanly to official source/search links when full text isn't licensed.
 */
export async function searchAuthorizedLyrics(
  rawQuery: string,
  hints: { artist?: string; title?: string; geniusToken?: string } = {}
): Promise<LyricsSearchResult | null> {
  const query = rawQuery.normalize('NFC').trim();
  if (!query) return null;

  // 1. LRCLIB (free, open, supports plain & synced lyrics) — try raw query first, then artist+title hint
  const queriesToTry = Array.from(
    new Set([
      query,
      ...(hints.artist && hints.title ? [`${hints.artist} ${hints.title}`] : []),
    ])
  );

  for (const lrcQuery of queriesToTry) {
    const lrclib = await fetchJsonWithTimeout<LrclibTrack[]>(
      `https://lrclib.net/api/search?q=${encodeURIComponent(lrcQuery)}`,
      { timeoutMs: 5000 }
    );
    if (lrclib.ok && Array.isArray(lrclib.data)) {
      const candidates = lrclib.data.filter(
        (item) => Boolean(item.plainLyrics?.trim() || item.syncedLyrics?.trim())
      );
      // Prefer entries whose artistName differs from trackName (authentic artist metadata over uploader stubs)
      const withLyrics =
        candidates.find(
          (item) =>
            item.artistName &&
            item.trackName &&
            item.artistName.trim().toLowerCase() !== item.trackName.trim().toLowerCase()
        ) ?? candidates[0];
      if (withLyrics) {
        const plain = withLyrics.plainLyrics?.trim();
        const cleanedSynced = withLyrics.syncedLyrics
          ?.replace(/\[\d{2}:\d{2}(?:\.\d{2,3})?\]\s*/g, '')
          .trim();
        const title = withLyrics.trackName?.trim() || hints.title || query;
        const artist = withLyrics.artistName?.trim() || hints.artist || 'Unknown Artist';
        return {
          title,
          artist,
          album: withLyrics.albumName?.trim(),
          lyrics: plain || cleanedSynced,
          syncedLyrics: withLyrics.syncedLyrics?.trim(),
          sourceName: 'LRCLIB',
          sourceUrl: `https://lrclib.net/search?q=${encodeURIComponent(`${artist} ${title}`)}`,
        };
      }
    }
  }
  const lrcQuery = hints.artist && hints.title ? `${hints.artist} ${hints.title}` : query;

  // 2. Lyrics.ovh (requires artist + title)
  const parsedPair = splitArtistTitle(query);
  const artist = hints.artist ?? parsedPair.artist;
  const title = hints.title ?? parsedPair.title;

  if (artist && title) {
    const ovh = await fetchJsonWithTimeout<LyricsOvhResponse>(
      `https://api.lyrics.ovh/v1/${encodeURIComponent(artist)}/${encodeURIComponent(title)}`,
      { timeoutMs: 5000 }
    );
    if (ovh.ok && ovh.data?.lyrics?.trim()) {
      return {
        title,
        artist,
        lyrics: ovh.data.lyrics.trim(),
        sourceName: 'Lyrics.ovh',
        sourceUrl: `https://genius.com/search?q=${encodeURIComponent(`${artist} ${title}`)}`,
      };
    }
  }

  // 3. Official Genius API (metadata + official Genius lyrics link when GENIUS_ACCESS_TOKEN is configured)
  const geniusToken = (hints.geniusToken ?? process.env.GENIUS_ACCESS_TOKEN ?? '').trim();
  if (geniusToken) {
    const genius = await fetchJsonWithTimeout<GeniusSearchResponse>(
      `https://api.genius.com/search?q=${encodeURIComponent(lrcQuery)}`,
      {
        timeoutMs: 5000,
        headers: { Authorization: `Bearer ${geniusToken}` },
      }
    );
    const hit = genius.data?.response?.hits?.[0]?.result;
    if (hit?.url && hit.title) {
      return {
        title: hit.title,
        artist: hit.primary_artist?.name ?? artist ?? 'Genius',
        sourceName: 'Genius Official API',
        sourceUrl: hit.url,
        thumbnailUrl: hit.song_art_image_thumbnail_url,
        isExcerptOnly: true,
        note: 'Full lyrics text is hosted on Genius under publisher licensing — open the official Genius link below.',
      };
    }
  }

  // 4. Clean official link fallback when full text isn't licensed in public APIs
  const displayArtist = artist ?? '';
  const displayTitle = title ?? query;
  return {
    title: displayTitle,
    artist: displayArtist || 'Search Lyrics',
    sourceName: 'Authorized Lyrics Link',
    sourceUrl: `https://genius.com/search?q=${encodeURIComponent(lrcQuery)}`,
    isExcerptOnly: true,
    note: 'Full licensed lyrics were not found in LRCLIB or Lyrics.ovh for this song. Use the official search link above.',
  };
}
