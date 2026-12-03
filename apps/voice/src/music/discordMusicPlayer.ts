import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { createRequire } from 'node:module';
import {
  AudioPlayerStatus,
  createAudioPlayer,
  createAudioResource,
  entersState,
  getVoiceConnection,
  joinVoiceChannel,
  NoSubscriberBehavior,
  StreamType,
  VoiceConnectionStatus,
  type AudioPlayer,
  type AudioResource,
  type DiscordGatewayAdapterCreator,
  type VoiceConnection,
} from '@discordjs/voice';
import type { StructuredLogger } from '@cardoso/database';
import type { MusicQueueManager, MusicTrack } from './musicQueueManager.js';
import type { MusicSearchResult } from './musicSearch.js';

const require = createRequire(import.meta.url);

export interface DiscordMusicJoinParams {
  guildId: string;
  voiceChannelId: string;
  adapterCreator: DiscordGatewayAdapterCreator;
  onTrackStart?: (track: MusicTrack) => Promise<void>;
}

interface GuildLiveMusicSession {
  guildId: string;
  voiceChannelId: string;
  connection: VoiceConnection;
  player: AudioPlayer;
  ffmpegProc: ChildProcess | null;
  currentResource: AudioResource | null;
  idleTimer: NodeJS.Timeout | null;
  suppressNextIdle: boolean;
  onTrackStart?: (track: MusicTrack) => Promise<void>;
}

interface CachedSearchEntry {
  results: MusicSearchResult[];
  expiresAt: number;
}

let resolvedFfmpegBinary: string | null | undefined;

export function resolveFfmpegExecutable(): string | null {
  if (resolvedFfmpegBinary !== undefined) return resolvedFfmpegBinary;

  const candidates: string[] = [];
  if (process.env.FFMPEG_PATH?.trim()) {
    candidates.push(process.env.FFMPEG_PATH.trim());
  }
  candidates.push('ffmpeg');

  // Optional ffmpeg-static fallback (crucial for KataBump/Pterodactyl Linux containers without apt ffmpeg)
  try {
    const staticPath = require('ffmpeg-static') as string | null;
    if (typeof staticPath === 'string' && staticPath.trim()) {
      candidates.push(staticPath.trim());
    }
  } catch {
    // ffmpeg-static not installed; rely on system ffmpeg
  }

  for (const bin of candidates) {
    try {
      const check = spawnSync(bin, ['-version'], { stdio: 'ignore', timeout: 3000 });
      if (check.status === 0) {
        resolvedFfmpegBinary = bin;
        return bin;
      }
    } catch {
      // try next candidate
    }
  }

  resolvedFfmpegBinary = null;
  return null;
}

/**
 * Live @discordjs/voice + FFmpeg Music Streaming Player.
 * Privacy invariant: always joins with `selfDeaf: true` (playback-only, zero listening).
 */
export class DiscordMusicPlayer {
  private readonly manager: MusicQueueManager;
  private readonly logger: StructuredLogger;
  private readonly sessions = new Map<string, GuildLiveMusicSession>();
  private readonly searchCache = new Map<string, CachedSearchEntry>();

  constructor(manager: MusicQueueManager, logger: StructuredLogger) {
    this.manager = manager;
    this.logger = logger;
  }

  cacheSearchResults(guildId: string, userId: string, results: MusicSearchResult[]): void {
    this.searchCache.set(`${guildId}:${userId}`, {
      results: results.slice(0, 5),
      expiresAt: Date.now() + 5 * 60 * 1000,
    });
  }

  getCachedSearchResult(guildId: string, userId: string, index: number): MusicSearchResult | null {
    const entry = this.searchCache.get(`${guildId}:${userId}`);
    if (!entry || Date.now() > entry.expiresAt) {
      this.searchCache.delete(`${guildId}:${userId}`);
      return null;
    }
    return entry.results[index] ?? null;
  }

  hasActiveConnection(guildId: string): boolean {
    return this.sessions.has(guildId);
  }

  private killFfmpeg(session: GuildLiveMusicSession): void {
    if (session.ffmpegProc) {
      try {
        session.ffmpegProc.kill('SIGKILL');
      } catch {
        // already dead
      }
      session.ffmpegProc = null;
    }
  }

  private clearIdleTimer(session: GuildLiveMusicSession): void {
    if (session.idleTimer) {
      clearTimeout(session.idleTimer);
      session.idleTimer = null;
    }
  }

  private async ensureSession(params: DiscordMusicJoinParams): Promise<GuildLiveMusicSession> {
    const existing = this.sessions.get(params.guildId);
    if (
      existing &&
      existing.voiceChannelId === params.voiceChannelId &&
      existing.connection.state.status === VoiceConnectionStatus.Ready
    ) {
      if (params.onTrackStart) existing.onTrackStart = params.onTrackStart;
      return existing;
    }

    if (existing) {
      this.disconnectGuild(params.guildId);
    } else {
      const stale = getVoiceConnection(params.guildId);
      if (stale) {
        try {
          stale.destroy();
        } catch {
          // ignore
        }
      }
    }

    const connection = joinVoiceChannel({
      channelId: params.voiceChannelId,
      guildId: params.guildId,
      adapterCreator: params.adapterCreator,
      selfDeaf: true, // Strictly playback-only — CARDOSO MUSIC never receives voice audio
      selfMute: false,
    });

    try {
      await entersState(connection, VoiceConnectionStatus.Ready, 15_000);
    } catch (error) {
      try {
        connection.destroy();
      } catch {
        // ignore
      }
      throw new Error(
        `Could not connect to your voice channel in time: ${
          error instanceof Error ? error.message : 'handshake timeout'
        }`
      );
    }

    const player = createAudioPlayer({
      behaviors: { noSubscriber: NoSubscriberBehavior.Pause },
    });
    connection.subscribe(player);

    const session: GuildLiveMusicSession = {
      guildId: params.guildId,
      voiceChannelId: params.voiceChannelId,
      connection,
      player,
      ffmpegProc: null,
      currentResource: null,
      idleTimer: null,
      suppressNextIdle: false,
      onTrackStart: params.onTrackStart,
    };

    player.on(AudioPlayerStatus.Idle, () => {
      this.killFfmpeg(session);
      if (session.suppressNextIdle) {
        session.suppressNextIdle = false;
        return;
      }

      const advanced = this.manager.advanceTrack(params.guildId);
      if (advanced.next) {
        try {
          this.streamTrackIntoSession(session, advanced.next);
          if (session.onTrackStart) {
            void session.onTrackStart(advanced.next).catch(() => undefined);
          }
        } catch (err) {
          this.logger.warn('Failed starting next queued track', {
            guildId: params.guildId,
            reason: err instanceof Error ? err.message : String(err),
          });
        }
      } else {
        // Auto-disconnect cleanly after 3 minutes of idle queue to conserve RAM
        this.clearIdleTimer(session);
        session.idleTimer = setTimeout(() => {
          const st = this.manager.getState(params.guildId);
          if (!st.currentTrack) {
            this.disconnectGuild(params.guildId);
          }
        }, 3 * 60 * 1000);
        session.idleTimer.unref?.();
      }
    });

    player.on('error', (err) => {
      this.logger.warn('Music AudioPlayer error; advancing queue', {
        guildId: params.guildId,
        reason: err.message,
      });
      this.killFfmpeg(session);
    });

    connection.on(VoiceConnectionStatus.Disconnected, async () => {
      try {
        await Promise.race([
          entersState(connection, VoiceConnectionStatus.Signalling, 5_000),
          entersState(connection, VoiceConnectionStatus.Connecting, 5_000),
        ]);
      } catch {
        this.stopAndDisconnect(params.guildId);
      }
    });

    this.sessions.set(params.guildId, session);
    return session;
  }

  private streamTrackIntoSession(session: GuildLiveMusicSession, track: MusicTrack): void {
    const ffmpegBin = resolveFfmpegExecutable();
    if (!ffmpegBin) {
      throw new Error(
        'FFmpeg is not installed on this host, so live music audio streaming cannot start.'
      );
    }

    this.clearIdleTimer(session);
    this.killFfmpeg(session);

    const volPercent = this.manager.getState(session.guildId).volume;
    const volRatio = Math.max(0.1, Math.min(1.5, volPercent / 100)).toFixed(2);

    // Encode directly to 48kHz stereo Ogg/Opus via FFmpeg's built-in libopus:
    // - Zero native @discordjs/opus / node-opus / opusscript addons required
    // - 10x lower CPU on low-RAM / 25%-CPU cloud containers (KataBump / Render)
    const ffmpegArgs = [
      '-reconnect',
      '1',
      '-reconnect_streamed',
      '1',
      '-reconnect_delay_max',
      '5',
      '-i',
      track.url,
      '-analyzeduration',
      '0',
      '-loglevel',
      'error',
      '-vn',
      '-filter:a',
      `volume=${volRatio}`,
      '-c:a',
      'libopus',
      '-b:a',
      '96k',
      '-vbr',
      'on',
      '-compression_level',
      '5',
      '-frame_duration',
      '20',
      '-ar',
      '48000',
      '-ac',
      '2',
      '-f',
      'ogg',
      'pipe:1',
    ];

    const proc = spawn(ffmpegBin, ffmpegArgs, {
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    proc.on('error', (err) => {
      this.logger.warn('FFmpeg process spawn error', {
        guildId: session.guildId,
        reason: err.message,
      });
    });

    let errTail = '';
    proc.stderr?.on('data', (chunk: Buffer) => {
      errTail = (errTail + chunk.toString()).slice(-300);
    });
    proc.once('exit', (code) => {
      if (code && code !== 0 && code !== 255 && errTail.trim()) {
        this.logger.warn('FFmpeg music stream exited with stderr', {
          guildId: session.guildId,
          code,
          stderr: errTail.trim(),
        });
      }
    });

    session.ffmpegProc = proc;

    const resource = createAudioResource(proc.stdout, {
      inputType: StreamType.OggOpus,
      inlineVolume: false,
    });
    session.currentResource = resource;

    session.player.play(resource);
    this.logger.info('CARDOSO MUSIC streaming live Ogg/Opus audio into Discord Voice Channel', {
      guildId: session.guildId,
      title: track.title,
      source: track.source,
      sourceHost: track.sourceHost,
      volumePercent: volPercent,
    });
  }

  async playTrack(params: DiscordMusicJoinParams, track: MusicTrack): Promise<void> {
    const session = await this.ensureSession(params);
    session.suppressNextIdle = session.player.state.status !== AudioPlayerStatus.Idle;
    this.streamTrackIntoSession(session, track);
  }

  pauseGuild(guildId: string): void {
    const session = this.sessions.get(guildId);
    session?.player.pause(true);
  }

  resumeGuild(guildId: string): void {
    const session = this.sessions.get(guildId);
    session?.player.unpause();
  }

  applyVolume(guildId: string, _percent: number): void {
    const session = this.sessions.get(guildId);
    const current = this.manager.getState(guildId).currentTrack;
    // For live streams, seamlessly restart FFmpeg with the new volume filter;
    // for on-demand tracks, the new volume takes effect immediately on restart/next track.
    if (session && current?.isLiveStream) {
      session.suppressNextIdle = true;
      this.streamTrackIntoSession(session, current);
    }
  }

  skipGuild(guildId: string, nextTrack: MusicTrack | null): void {
    const session = this.sessions.get(guildId);
    if (!session) return;

    session.suppressNextIdle = true;
    this.killFfmpeg(session);
    if (nextTrack) {
      this.streamTrackIntoSession(session, nextTrack);
    } else {
      session.player.stop(true);
    }
  }

  disconnectGuild(guildId: string): void {
    const session = this.sessions.get(guildId);
    if (!session) return;

    session.suppressNextIdle = true;
    this.clearIdleTimer(session);
    this.killFfmpeg(session);
    try {
      session.player.stop(true);
    } catch {
      // ignore
    }
    try {
      session.connection.destroy();
    } catch {
      // ignore
    }
    this.sessions.delete(guildId);
  }

  stopAndDisconnect(guildId: string): void {
    this.manager.stop(guildId);
    this.disconnectGuild(guildId);
  }
}
