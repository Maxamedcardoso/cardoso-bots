import { fetchJsonWithTimeout, ProviderHealthTracker } from './providerUtils.js';
import type {
  MusicProviderAdapter,
  MusicSearchResult,
  ProviderHealthStatus,
  ProviderSearchContext,
} from './types.js';

interface ArchiveDoc {
  identifier?: string;
  title?: string;
  creator?: string | string[];
  'access-restricted-item'?: string | boolean;
}

interface ArchiveSearchResponse {
  response?: {
    docs?: ArchiveDoc[];
  };
}

interface ArchiveFilesResponse {
  result?: Array<{
    name?: string;
    length?: string;
    format?: string;
    private?: string;
    source?: string;
  }>;
}

const PLAYABLE_ARCHIVE_EXTS = ['.mp3', '.m4a', '.ogg', '.opus', '.flac', '.wav'];

function sanitizeLuceneToken(token: string): string {
  return token.replace(/[+\-&|!(){}[\]^"~*?:\\/]/g, ' ').trim();
}

function buildArchiveLuceneQuery(rawQuery: string): string | null {
  const words = rawQuery
    .normalize('NFC')
    .split(/\s+/)
    .map(sanitizeLuceneToken)
    .filter((w) => w.length >= 2);
  if (words.length === 0) return null;

  const phrase = words.join(' ');
  const andClause = words.map((w) => `"${w}"`).join(' AND ');
  // Targeted search on title/creator/subject/description while excluding borrow/lending restricted items
  return `mediatype:audio AND -access-restricted-item:true AND (title:("${phrase}") OR creator:("${phrase}") OR (${andClause}))`;
}

/**
 * Internet Archive Audio Adapter (Zero API Key Required).
 * Strictly filters out access-restricted/private items and only returns verified public audio files.
 */
export class InternetArchiveMusicProvider implements MusicProviderAdapter {
  readonly id = 'archive' as const;
  readonly name = 'Internet Archive';
  readonly supportsPlayback = true;
  private readonly health = new ProviderHealthTracker('archive', 'Internet Archive', true);

  isConfigured(): boolean {
    return true;
  }

  private async runSearchQuery(
    query: string,
    limit: number,
    timeoutMs: number
  ): Promise<ArchiveDoc[]> {
    const lucene = buildArchiveLuceneQuery(query);
    if (!lucene) return [];

    const searchUrl = `https://archive.org/advancedsearch.php?q=${encodeURIComponent(
      lucene
    )}&fl[]=identifier,title,creator,access-restricted-item&rows=${Math.max(
      limit,
      5
    )}&output=json`;

    const startedAt = Date.now();
    const res = await fetchJsonWithTimeout<ArchiveSearchResponse>(searchUrl, { timeoutMs });
    if (!res.ok || !res.data) {
      this.health.recordFailure(res.error ?? 'Internet Archive search error', Date.now() - startedAt);
      return [];
    }
    this.health.recordSuccess(Date.now() - startedAt);

    return (res.data.response?.docs ?? []).filter(
      (doc) =>
        Boolean(doc.identifier) &&
        doc['access-restricted-item'] !== true &&
        doc['access-restricted-item'] !== 'true'
    );
  }

  async search(ctx: ProviderSearchContext): Promise<MusicSearchResult[]> {
    if (this.health.isInCooldown()) return [];

    const queries = Array.from(new Set([ctx.originalQuery, ctx.variants[1]].filter((q): q is string => Boolean(q))));
    const docBatches = await Promise.all(
      queries.map((q) => this.runSearchQuery(q, ctx.limit, Math.min(ctx.timeoutMs, 5000)))
    );
    const docsMap = new Map<string, ArchiveDoc>();
    for (const batch of docBatches) {
      for (const d of batch) {
        if (d.identifier && !docsMap.has(d.identifier)) docsMap.set(d.identifier, d);
      }
    }
    const docs = Array.from(docsMap.values());
    if (docs.length === 0) return [];

    const resolved = await Promise.all(
      docs.slice(0, Math.min(ctx.limit, 4)).map(async (doc): Promise<MusicSearchResult | null> => {
        const id = doc.identifier!;
        const metaRes = await fetchJsonWithTimeout<ArchiveFilesResponse>(
          `https://archive.org/metadata/${encodeURIComponent(id)}/files`,
          { timeoutMs: 4500 }
        );
        if (!metaRes.ok || !metaRes.data) return null;

        const files = metaRes.data.result ?? [];
        const publicAudioFiles = files.filter((f) => {
          if (!f.name || f.private === 'true') return false;
          const lower = f.name.toLowerCase();
          return PLAYABLE_ARCHIVE_EXTS.some((ext) => lower.endsWith(ext));
        });

        // Prefer .mp3 / .m4a / .ogg over huge lossless files for low-RAM FFmpeg streaming
        const chosen =
          publicAudioFiles.find((f) => f.name!.toLowerCase().endsWith('.mp3')) ??
          publicAudioFiles.find((f) => f.name!.toLowerCase().endsWith('.m4a')) ??
          publicAudioFiles.find((f) => f.name!.toLowerCase().endsWith('.ogg')) ??
          publicAudioFiles[0];

        if (!chosen?.name) return null;

        const creator = Array.isArray(doc.creator)
          ? doc.creator[0]
          : typeof doc.creator === 'string'
            ? doc.creator
            : 'Internet Archive';
        const duration = chosen.length ? Math.round(Number(chosen.length)) || undefined : undefined;
        const encodedFilePath = chosen.name
          .split('/')
          .map((seg) => encodeURIComponent(seg))
          .join('/');

        return {
          id,
          title: (doc.title || chosen.name).trim().slice(0, 120),
          artist: (creator || 'Internet Archive').trim().slice(0, 80),
          url: `https://archive.org/download/${encodeURIComponent(id)}/${encodedFilePath}`,
          sourceUrl: `https://archive.org/details/${encodeURIComponent(id)}`,
          thumbnailUrl: `https://archive.org/services/img/${encodeURIComponent(id)}`,
          source: 'archive',
          providerLabel: 'Internet Archive (Public Audio)',
          availability: 'full',
          durationSeconds: duration,
          isLiveStream: false,
        };
      })
    );

    return resolved.filter((r): r is MusicSearchResult => r !== null);
  }

  async checkHealth(): Promise<ProviderHealthStatus> {
    const startedAt = Date.now();
    const res = await fetchJsonWithTimeout<ArchiveSearchResponse>(
      'https://archive.org/advancedsearch.php?q=mediatype:audio&fl[]=identifier&rows=1&output=json',
      { timeoutMs: 6500 }
    );
    if (res.ok) {
      this.health.recordSuccess(Date.now() - startedAt);
      return this.health.snapshot(true, 'Internet Archive audio search online.');
    }
    this.health.recordFailure(res.error ?? 'Unreachable', Date.now() - startedAt);
    return this.health.snapshot(true, `Internet Archive error: ${res.error ?? 'unknown'}`);
  }
}
