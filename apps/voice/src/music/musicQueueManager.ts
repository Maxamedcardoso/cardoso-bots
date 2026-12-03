import crypto from 'node:crypto';

export type MusicSourceKind = 'audius' | 'radio' | 'archive' | 'quran' | 'direct';
export type MusicLoopMode = 'off' | 'track' | 'queue';

export interface MusicTrack {
  id: string;
  url: string;
  title: string;
  artist?: string;
  source?: MusicSourceKind;
  durationSeconds?: number;
  isLiveStream?: boolean;
  requestedBy: string;
  sourceHost: string;
  addedAt: string;
}

export interface GuildMusicState {
  guildId: string;
  playbackOnly: true; // Privacy invariant: CARDOSO MUSIC never listens to voice audio
  status: 'idle' | 'playing' | 'paused';
  loopMode: MusicLoopMode;
  volume: number; // 10 - 150 percent
  currentTrack: MusicTrack | null;
  queue: MusicTrack[];
  updatedAt: string;
}

const DIRECT_AUDIO_EXTENSIONS = ['.mp3', '.ogg', '.wav', '.flac', '.aac', '.opus', '.m3u8', '.m4a'];

const AUTHORIZED_PUBLIC_HOSTS = new Set([
  'archive.org',
  'upload.wikimedia.org',
  'cdn.pixabay.com',
  'freesound.org',
  'cdn.freesound.org',
  'api.audius.co',
  'discoveryprovider.audius.co',
  'stream.radioparadise.com',
  'ice1.somafm.com',
  'ice2.somafm.com',
  'ice4.somafm.com',
  'radio.mp3islam.com',
  'download.quranicaudio.com',
  'das-sa39.cdnstream1.com',
  'serverkw.quran-uni.com',
]);

const BLOCKED_SCRAPING_HOSTS = [
  'youtube.com',
  'www.youtube.com',
  'youtu.be',
  'music.youtube.com',
  'spotify.com',
  'open.spotify.com',
  'soundcloud.com',
  'music.apple.com',
];

export interface AudioSourceValidationResult {
  allowed: boolean;
  normalizedUrl?: string;
  host?: string;
  reason?: string;
}

function isPrivateOrLoopbackHost(host: string): boolean {
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '::1' ||
    host === '0.0.0.0' ||
    host.startsWith('10.') ||
    host.startsWith('192.168.') ||
    host.startsWith('169.254.') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return true;
  }
  const match172 = /^172\.(\d+)\./.exec(host);
  if (match172) {
    const second = Number(match172[1]);
    if (second >= 16 && second <= 31) return true;
  }
  return false;
}

/**
 * Enforces copyright and provider Terms of Service compliance for CARDOSO MUSIC:
 * - Requires HTTPS
 * - Blocks SSRF private/local addresses
 * - Blocks unauthorized third-party streaming/scraping platforms (YouTube/Spotify/etc.)
 * - Accepts direct authorized audio URLs (.mp3, .ogg, .wav, .flac, .aac, .opus, .m3u8)
 *   or approved licensed/public-domain/verified-search audio hosts.
 */
export function validateAuthorizedAudioSource(
  rawUrl: string,
  extraAllowedHosts: string[] = [],
  options: { trustedVerifiedStream?: boolean } = {}
): AudioSourceValidationResult {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return {
      allowed: false,
      reason: 'Invalid URL format. Please provide a direct HTTPS authorized audio stream URL.',
    };
  }

  if (parsed.protocol !== 'https:') {
    return {
      allowed: false,
      reason: 'Only secure HTTPS audio URLs are permitted.',
    };
  }

  const host = parsed.hostname.toLowerCase();

  if (isPrivateOrLoopbackHost(host)) {
    return {
      allowed: false,
      reason: 'Private/local network URLs are blocked for security.',
    };
  }

  if (BLOCKED_SCRAPING_HOSTS.some((blocked) => host === blocked || host.endsWith(`.${blocked}`))) {
    return {
      allowed: false,
      reason:
        'CARDOSO MUSIC respects copyright and provider Terms of Service and does not scrape or rip YouTube, Spotify, SoundCloud, or Apple Music. Search by song/radio name (e.g. `/music play query:lofi` or `/music radio`) or provide a direct authorized HTTPS audio URL.',
    };
  }

  const pathnameLower = parsed.pathname.toLowerCase();
  const hasAudioExtension = DIRECT_AUDIO_EXTENSIONS.some((ext) => pathnameLower.endsWith(ext));
  const extraSet = new Set(extraAllowedHosts.map((h) => h.toLowerCase()));
  const isApprovedHost =
    Boolean(options.trustedVerifiedStream) ||
    AUTHORIZED_PUBLIC_HOSTS.has(host) ||
    extraSet.has(host) ||
    host.endsWith('.audius.co') ||
    host.endsWith('.archive.org');

  if (!hasAudioExtension && !isApprovedHost) {
    return {
      allowed: false,
      reason:
        'URL must point to a direct authorized audio stream (.mp3, .ogg, .wav, .flac, .aac, .opus, .m3u8) or an approved licensed/public-domain audio host.',
    };
  }

  return {
    allowed: true,
    normalizedUrl: parsed.toString(),
    host,
  };
}

export class MusicQueueManager {
  private readonly states = new Map<string, GuildMusicState>();
  private readonly extraAllowedHosts: string[];
  private readonly isVoiceAiBusy?: (guildId: string) => boolean;

  constructor(options: {
    extraAllowedHosts?: string[];
    isVoiceAiBusy?: (guildId: string) => boolean;
  } = {}) {
    this.extraAllowedHosts = options.extraAllowedHosts ?? [];
    this.isVoiceAiBusy = options.isVoiceAiBusy;
  }

  getState(guildId: string): GuildMusicState {
    const existing = this.states.get(guildId);
    if (existing) {
      return {
        ...existing,
        queue: [...existing.queue],
      };
    }
    return {
      guildId,
      playbackOnly: true,
      status: 'idle',
      loopMode: 'off',
      volume: 85,
      currentTrack: null,
      queue: [],
      updatedAt: new Date().toISOString(),
    };
  }

  enqueue(input: {
    guildId: string;
    url: string;
    title?: string;
    artist?: string;
    source?: MusicSourceKind;
    durationSeconds?: number;
    isLiveStream?: boolean;
    trustedVerifiedStream?: boolean;
    requestedBy: string;
  }): { track: MusicTrack; startedImmediately: boolean; state: GuildMusicState } {
    if (this.isVoiceAiBusy?.(input.guildId)) {
      throw new Error(
        'CARDOSO VOICE AI is currently active in a voice channel in this server. Disconnect Voice AI with `/leave` before starting music playback.'
      );
    }

    const validation = validateAuthorizedAudioSource(input.url, this.extraAllowedHosts, {
      trustedVerifiedStream: input.trustedVerifiedStream,
    });
    if (!validation.allowed || !validation.normalizedUrl || !validation.host) {
      throw new Error(validation.reason ?? 'Unauthorized audio source.');
    }

    const existing = this.states.get(input.guildId) ?? {
      guildId: input.guildId,
      playbackOnly: true as const,
      status: 'idle' as const,
      loopMode: 'off' as const,
      volume: 85,
      currentTrack: null,
      queue: [],
      updatedAt: new Date().toISOString(),
    };

    const inferredName =
      input.title?.trim() ||
      decodeURIComponent(
        new URL(validation.normalizedUrl).pathname.split('/').pop() || validation.host
      );

    const track: MusicTrack = {
      id: `trk_${crypto.randomBytes(3).toString('hex')}`,
      url: validation.normalizedUrl,
      title: inferredName.slice(0, 120),
      artist: input.artist?.trim() ? input.artist.trim().slice(0, 80) : undefined,
      source: input.source ?? 'direct',
      durationSeconds: input.durationSeconds,
      isLiveStream: input.isLiveStream,
      requestedBy: input.requestedBy,
      sourceHost: validation.host,
      addedAt: new Date().toISOString(),
    };

    let startedImmediately = false;
    if (!existing.currentTrack) {
      existing.currentTrack = track;
      existing.status = 'playing';
      startedImmediately = true;
    } else {
      if (existing.queue.length >= 50) {
        throw new Error('Server music queue cap (50 tracks) reached.');
      }
      existing.queue.push(track);
    }

    existing.updatedAt = new Date().toISOString();
    this.states.set(input.guildId, existing);

    return {
      track,
      startedImmediately,
      state: this.getState(input.guildId),
    };
  }

  pause(guildId: string): GuildMusicState {
    const state = this.states.get(guildId);
    if (!state || !state.currentTrack) {
      throw new Error('Nothing is currently playing in this server.');
    }
    state.status = 'paused';
    state.updatedAt = new Date().toISOString();
    return this.getState(guildId);
  }

  resume(guildId: string): GuildMusicState {
    const state = this.states.get(guildId);
    if (!state || !state.currentTrack) {
      throw new Error('Nothing is paused in this server.');
    }
    state.status = 'playing';
    state.updatedAt = new Date().toISOString();
    return this.getState(guildId);
  }

  setLoopMode(guildId: string, mode: MusicLoopMode): GuildMusicState {
    const state = this.states.get(guildId) ?? {
      guildId,
      playbackOnly: true as const,
      status: 'idle' as const,
      loopMode: 'off' as const,
      volume: 85,
      currentTrack: null,
      queue: [],
      updatedAt: new Date().toISOString(),
    };
    state.loopMode = mode;
    state.updatedAt = new Date().toISOString();
    this.states.set(guildId, state);
    return this.getState(guildId);
  }

  cycleLoopMode(guildId: string): GuildMusicState {
    const current = this.getState(guildId).loopMode;
    const next: MusicLoopMode =
      current === 'off' ? 'track' : current === 'track' ? 'queue' : 'off';
    return this.setLoopMode(guildId, next);
  }

  setVolume(guildId: string, percent: number): GuildMusicState {
    const clamped = Math.max(10, Math.min(150, Math.round(percent)));
    const state = this.states.get(guildId) ?? {
      guildId,
      playbackOnly: true as const,
      status: 'idle' as const,
      loopMode: 'off' as const,
      volume: clamped,
      currentTrack: null,
      queue: [],
      updatedAt: new Date().toISOString(),
    };
    state.volume = clamped;
    state.updatedAt = new Date().toISOString();
    this.states.set(guildId, state);
    return this.getState(guildId);
  }

  /**
   * Called automatically when the active audio stream finishes naturally.
   * Respects `track` loop and `queue` loop modes.
   */
  advanceTrack(guildId: string): { previous: MusicTrack | null; next: MusicTrack | null; state: GuildMusicState } {
    const state = this.states.get(guildId);
    if (!state || !state.currentTrack) {
      return { previous: null, next: null, state: this.getState(guildId) };
    }

    const previous = state.currentTrack;
    if (state.loopMode === 'track') {
      state.status = 'playing';
      state.updatedAt = new Date().toISOString();
      return { previous, next: previous, state: this.getState(guildId) };
    }

    if (state.loopMode === 'queue') {
      state.queue.push(previous);
    }

    const next = state.queue.shift() ?? null;
    state.currentTrack = next;
    state.status = next ? 'playing' : 'idle';
    state.updatedAt = new Date().toISOString();
    return { previous, next, state: this.getState(guildId) };
  }

  skip(guildId: string): { skipped: MusicTrack | null; next: MusicTrack | null; state: GuildMusicState } {
    const state = this.states.get(guildId);
    if (!state || !state.currentTrack) {
      return { skipped: null, next: null, state: this.getState(guildId) };
    }

    const skipped = state.currentTrack;
    const next = state.queue.shift() ?? null;
    state.currentTrack = next;
    state.status = next ? 'playing' : 'idle';
    state.updatedAt = new Date().toISOString();

    return { skipped, next, state: this.getState(guildId) };
  }

  stop(guildId: string): GuildMusicState {
    this.states.delete(guildId);
    return this.getState(guildId);
  }
}
