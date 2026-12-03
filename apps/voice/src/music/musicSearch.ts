import {
  validateAuthorizedAudioSource,
  type MusicSourceKind,
} from './musicQueueManager.js';

export interface MusicSearchResult {
  title: string;
  artist: string;
  url: string;
  source: MusicSourceKind;
  durationSeconds?: number;
  isLiveStream?: boolean;
}

export type RadioPresetKey = 'quran' | 'somali' | 'lofi' | 'chill' | 'pop' | 'jazz';

export const RADIO_PRESETS: Record<RadioPresetKey, MusicSearchResult> = {
  quran: {
    title: 'Quran Radio — Abdulbasit Abdulsamad (24/7 Live)',
    artist: 'MP3Islam Live',
    url: 'https://radio.mp3islam.com/listen/abdulbasit/radio.mp3',
    source: 'radio',
    isLiveStream: true,
  },
  somali: {
    title: 'Quran Translation in Somali (24/7 Live)',
    artist: 'Somali Audio Radio',
    url: 'https://serverkw.quran-uni.com:8020/;',
    source: 'radio',
    isLiveStream: true,
  },
  lofi: {
    title: 'LITT Live — Lo-Fi & Chill Instrumental Beats (24/7)',
    artist: 'LITT Live Lo-Fi',
    url: 'https://das-sa39.cdnstream1.com/5582_128',
    source: 'radio',
    isLiveStream: true,
  },
  chill: {
    title: 'SomaFM Groove Salad — Ambient & Downtempo Beats (24/7)',
    artist: 'SomaFM',
    url: 'https://ice1.somafm.com/groovesalad-128-mp3',
    source: 'radio',
    isLiveStream: true,
  },
  pop: {
    title: 'Radio Paradise — Main Mix HD (Commercial-Free 24/7)',
    artist: 'Radio Paradise',
    url: 'https://stream.radioparadise.com/aac-128',
    source: 'radio',
    isLiveStream: true,
  },
  jazz: {
    title: 'SomaFM Sonic Universe — Nu-Jazz & Soulful Beats (24/7)',
    artist: 'SomaFM',
    url: 'https://ice2.somafm.com/sonicuniverse-128-mp3',
    source: 'radio',
    isLiveStream: true,
  },
};

export function formatDuration(seconds?: number, isLiveStream?: boolean): string {
  if (isLiveStream) return 'LIVE';
  if (!seconds || !Number.isFinite(seconds) || seconds <= 0) return 'Stream';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

async function searchAudius(query: string, limit: number): Promise<MusicSearchResult[]> {
  try {
    const url = `https://api.audius.co/v1/tracks/search?query=${encodeURIComponent(
      query
    )}&app_name=cardoso_bots`;
    const res = await fetch(url, {
      headers: { Accept: 'application/json', 'User-Agent': 'CARDOSO-BOTS/1.0' },
      signal: AbortSignal.timeout(6500),
    });
    if (!res.ok) return [];
    const json = (await res.json()) as {
      data?: Array<{
        id?: string;
        title?: string;
        duration?: number;
        is_streamable?: boolean;
        user?: { name?: string };
      }>;
    };
    const items = Array.isArray(json.data) ? json.data : [];
    const out: MusicSearchResult[] = [];
    for (const item of items) {
      if (!item.id || !item.title || item.is_streamable === false) continue;
      out.push({
        title: item.title.trim().slice(0, 110),
        artist: item.user?.name?.trim().slice(0, 70) || 'Audius Artist',
        url: `https://api.audius.co/v1/tracks/${encodeURIComponent(item.id)}/stream?app_name=cardoso_bots`,
        source: 'audius',
        durationSeconds: typeof item.duration === 'number' ? item.duration : undefined,
        isLiveStream: false,
      });
      if (out.length >= limit) break;
    }
    return out;
  } catch {
    return [];
  }
}

async function searchRadioBrowser(query: string, limit: number): Promise<MusicSearchResult[]> {
  const hosts = ['de1.api.radio-browser.info', 'nl1.api.radio-browser.info'];
  for (const host of hosts) {
    try {
      const url = `https://${host}/json/stations/search?name=${encodeURIComponent(
        query
      )}&hidebroken=true&order=clickcount&reverse=true&limit=${Math.max(limit * 2, 8)}`;
      const res = await fetch(url, {
        headers: { Accept: 'application/json', 'User-Agent': 'CARDOSO-BOTS/1.0' },
        signal: AbortSignal.timeout(5500),
      });
      if (!res.ok) continue;
      const stations = (await res.json()) as Array<{
        name?: string;
        country?: string;
        url_resolved?: string;
        bitrate?: number;
      }>;
      if (!Array.isArray(stations)) continue;

      const out: MusicSearchResult[] = [];
      const seenUrls = new Set<string>();
      for (const st of stations) {
        const streamUrl = st.url_resolved?.trim() ?? '';
        if (!streamUrl.startsWith('https://') || seenUrls.has(streamUrl)) continue;
        const safety = validateAuthorizedAudioSource(streamUrl, [], {
          trustedVerifiedStream: true,
        });
        if (!safety.allowed) continue;
        seenUrls.add(streamUrl);
        out.push({
          title: (st.name?.trim() || 'Live Radio Stream').slice(0, 110),
          artist: st.country?.trim() ? `Live Radio · ${st.country.trim()}` : 'Live Radio',
          url: streamUrl,
          source: 'radio',
          isLiveStream: true,
        });
        if (out.length >= limit) break;
      }
      if (out.length > 0) return out;
    } catch {
      // try fallback radio-browser mirror
    }
  }
  return [];
}

async function searchInternetArchive(query: string, limit: number): Promise<MusicSearchResult[]> {
  try {
    const searchUrl = `https://archive.org/advancedsearch.php?q=mediatype:audio+AND+(${encodeURIComponent(
      query
    )})&fl[]=identifier,title,creator&rows=${limit}&output=json`;
    const res = await fetch(searchUrl, {
      headers: { Accept: 'application/json', 'User-Agent': 'CARDOSO-BOTS/1.0' },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return [];
    const json = (await res.json()) as {
      response?: { docs?: Array<{ identifier?: string; title?: string; creator?: string | string[] }> };
    };
    const docs = json.response?.docs ?? [];
    const out: MusicSearchResult[] = [];

    for (const doc of docs.slice(0, Math.min(limit, 3))) {
      if (!doc.identifier) continue;
      try {
        const metaRes = await fetch(
          `https://archive.org/metadata/${encodeURIComponent(doc.identifier)}/files`,
          { signal: AbortSignal.timeout(4500) }
        );
        if (!metaRes.ok) continue;
        const meta = (await metaRes.json()) as {
          result?: Array<{ name?: string; length?: string }>;
        };
        const audioFile = (meta.result ?? []).find((f) => {
          const lower = (f.name ?? '').toLowerCase();
          return lower.endsWith('.mp3') || lower.endsWith('.ogg') || lower.endsWith('.m4a');
        });
        if (!audioFile?.name) continue;
        const creator = Array.isArray(doc.creator)
          ? doc.creator[0]
          : typeof doc.creator === 'string'
            ? doc.creator
            : 'Internet Archive';
        out.push({
          title: (doc.title || audioFile.name).slice(0, 110),
          artist: (creator || 'Internet Archive').slice(0, 70),
          url: `https://archive.org/download/${encodeURIComponent(doc.identifier)}/${encodeURIComponent(
            audioFile.name
          )}`,
          source: 'archive',
          durationSeconds: audioFile.length ? Number(audioFile.length) || undefined : undefined,
          isLiveStream: false,
        });
      } catch {
        // skip individual archive item
      }
    }
    return out;
  } catch {
    return [];
  }
}

/**
 * Checks whether an unknown public HTTPS URL serves a real audio MIME type
 * (e.g. direct Icecast/Shoutcast or CDN stream without a file extension).
 */
export async function probeHttpsAudioStream(rawUrl: string): Promise<boolean> {
  const preCheck = validateAuthorizedAudioSource(rawUrl, [], { trustedVerifiedStream: true });
  if (!preCheck.allowed || !preCheck.normalizedUrl) return false;

  try {
    const res = await fetch(preCheck.normalizedUrl, {
      method: 'HEAD',
      redirect: 'follow',
      headers: { 'User-Agent': 'CARDOSO-BOTS/1.0' },
      signal: AbortSignal.timeout(4500),
    });
    const ct = (res.headers.get('content-type') ?? '').toLowerCase();
    return (
      ct.startsWith('audio/') ||
      ct.includes('ogg') ||
      ct.includes('mpegurl') ||
      ct.includes('aac') ||
      ct.includes('octet-stream')
    );
  } catch {
    return false;
  }
}

/**
 * Searches official legal open audio sources (Audius + Radio Browser + Internet Archive)
 * by song name, artist, genre, Qur'an, or radio keyword. Zero API keys required.
 */
export async function searchAuthorizedMusic(
  rawQuery: string,
  limit = 5
): Promise<MusicSearchResult[]> {
  const query = rawQuery.trim();
  if (!query) return [];

  const lower = query.toLowerCase();
  const preferRadio =
    /\b(radio|fm|live|quran|quraan|somali|soomaali|bbc|voa|nasheed|lofi|chill|jazz)\b/.test(lower);

  const [audiusResults, radioResults] = await Promise.all([
    searchAudius(query, limit),
    searchRadioBrowser(query, limit),
  ]);

  let combined: MusicSearchResult[] = preferRadio
    ? [...radioResults.slice(0, 3), ...audiusResults]
    : [...audiusResults.slice(0, 4), ...radioResults];

  // Fallback to Internet Archive if few matches found
  if (combined.length < 2) {
    const archiveResults = await searchInternetArchive(query, 3);
    combined = [...combined, ...archiveResults];
  }

  // Deduplicate by URL and cap at requested limit
  const unique: MusicSearchResult[] = [];
  const seen = new Set<string>();
  for (const item of combined) {
    if (seen.has(item.url)) continue;
    seen.add(item.url);
    unique.push(item);
    if (unique.length >= limit) break;
  }

  return unique;
}

/**
 * Resolves either a direct HTTPS audio URL OR a human search query (song/artist/radio)
 * into a validated, immediately playable MusicSearchResult.
 */
export async function resolveMusicInput(
  rawInput: string,
  extraAllowedHosts: string[] = []
): Promise<{
  result: MusicSearchResult;
  trustedVerifiedStream: boolean;
}> {
  const input = rawInput.trim();
  if (!input) {
    throw new Error('Please type a song name, radio station, or HTTPS audio URL.');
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
          source: 'direct',
        },
        trustedVerifiedStream: false,
      };
    }

    // If blocked for copyright/security/non-HTTPS, reject immediately
    if (strict.reason && (strict.reason.includes('copyright') || strict.reason.includes('Private') || strict.reason.includes('HTTPS'))) {
      throw new Error(strict.reason);
    }

    // Otherwise check if this public HTTPS URL returns a real audio/* Content-Type (e.g. Icecast radio stream)
    const isRealAudio = await probeHttpsAudioStream(input);
    if (!isRealAudio) {
      throw new Error(
        strict.reason ??
          'That URL does not appear to be a direct authorized audio stream. Try searching by song/radio name instead!'
      );
    }

    const parsed = new URL(input);
    return {
      result: {
        title: decodeURIComponent(parsed.pathname.split('/').pop() || parsed.hostname) || parsed.hostname,
        artist: parsed.hostname,
        url: parsed.toString(),
        source: 'radio',
        isLiveStream: true,
      },
      trustedVerifiedStream: true,
    };
  }

  // Check instant radio presets first for crisp 1-word requests (e.g. "quran", "lofi", "somali")
  const presetKey = input.toLowerCase() as RadioPresetKey;
  if (presetKey in RADIO_PRESETS) {
    return {
      result: RADIO_PRESETS[presetKey],
      trustedVerifiedStream: true,
    };
  }

  const matches = await searchAuthorizedMusic(input, 5);
  if (matches.length === 0) {
    throw new Error(
      `No authorized tracks or radio streams found for "${input}". Try another title/artist, or use \`/music radio\` (quran, somali, lofi, chill, pop, jazz)!`
    );
  }

  return {
    result: matches[0]!,
    trustedVerifiedStream: true,
  };
}
