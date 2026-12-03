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

const PLAYBACK_CONFIRM_TIMEOUT_MS = 12_000;
const MAX_CONSECUTIVE_TRACK_FAILURES = 3;

export interface DiscordMusicJoinParams {
  guildId: string;
  voiceChannelId: string;
  adapterCreator: DiscordGatewayAdapterCreator;
  onTrackStart?: (track: MusicTrack) => Promise<void>;
  onTrackError?: (track: MusicTrack, reason: string) => Promise<void>;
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
  consecutiveFailures: number;
  rejoinAttempts: number;
  trackStartedAtMs: number;
  seekOffsetSeconds: number;
  onTrackStart?: (track: MusicTrack) => Promise<void>;
  onTrackError?: (track: MusicTrack, reason: string) => Promise<void>;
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

function buildFfmpegHeaderString(headers?: Record<string, string>): string | null {
  if (!headers) return null;
  const entries = Object.entries(headers).filter(
    ([k, v]) => k.trim() && v.trim() && !/[\r\n]/.test(k) && !/[\r\n]/.test(v)
  );
  if (entries.length === 0) return null;
  return entries.map(([k, v]) => `${k}: ${v}`).join('\r\n') + '\r\n';
}

/**
 * Live @discordjs/voice + FFmpeg Music Streaming Player.
 * Privacy invariant: always joins with `selfDeaf: true` (playback-only, zero listening).
 * Reliability: confirms AudioPlayerStatus.Playing before announcing track start,
 * recovers transient voice disconnects, and avoids endless retry loops.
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
      if (params.onTrackError) existing.onTrackError = params.onTrackError;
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
      consecutiveFailures: 0,
      rejoinAttempts: 0,
      trackStartedAtMs: 0,
      seekOffsetSeconds: 0,
      onTrackStart: params.onTrackStart,
      onTrackError: params.onTrackError,
    };

    player.on(AudioPlayerStatus.Idle, () => {
      this.killFfmpeg(session);
      if (session.suppressNextIdle) {
        session.suppressNextIdle = false;
        return;
      }

      void this.handleNaturalIdleAdvance(session);
    });

    player.on('error', (err) => {
      this.logger.warn('Music AudioPlayer error', {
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
        await entersState(connection, VoiceConnectionStatus.Ready, 10_000);
        session.rejoinAttempts = 0;
      } catch {
        if (session.rejoinAttempts < 1) {
          session.rejoinAttempts += 1;
          try {
            connection.rejoin();
            await entersState(connection, VoiceConnectionStatus.Ready, 10_000);
            this.logger.info('Recovered Discord voice connection via rejoin', {
              guildId: params.guildId,
            });
            return;
          } catch {
            // fall through to clean disconnect
          }
        }
        this.logger.warn('Voice connection lost after recovery attempt; disconnecting session', {
          guildId: params.guildId,
        });
        this.stopAndDisconnect(params.guildId);
      }
    });

    this.sessions.set(params.guildId, session);
    return session;
  }

  private async handleNaturalIdleAdvance(session: GuildLiveMusicSession): Promise<void> {
    let advanced = this.manager.advanceTrack(session.guildId);
    while (advanced.next) {
      try {
        await this.startTrackWithRetries(session, advanced.next, 0);
        session.consecutiveFailures = 0;
        if (session.onTrackStart) {
          await session.onTrackStart(advanced.next).catch(() => undefined);
        }
        return;
      } catch (err) {
        session.consecutiveFailures += 1;
        const reason = err instanceof Error ? err.message : String(err);
        this.logger.warn('Failed starting next queued track', {
          guildId: session.guildId,
          trackTitle: advanced.next.title,
          consecutiveFailures: session.consecutiveFailures,
          reason,
        });
        if (session.onTrackError) {
          await session.onTrackError(advanced.next, reason).catch(() => undefined);
        }
        if (session.consecutiveFailures >= MAX_CONSECUTIVE_TRACK_FAILURES) {
          this.logger.warn('Stopping queue advance after consecutive stream failures', {
            guildId: session.guildId,
          });
          this.manager.stop(session.guildId);
          break;
        }
        advanced = this.manager.advanceTrack(session.guildId);
      }
    }

    // Auto-disconnect cleanly after 3 minutes of idle queue to conserve RAM
    this.clearIdleTimer(session);
    session.idleTimer = setTimeout(() => {
      const st = this.manager.getState(session.guildId);
      if (!st.currentTrack) {
        this.disconnectGuild(session.guildId);
      }
    }, 3 * 60 * 1000);
    session.idleTimer.unref?.();
  }

  private async spawnAndConfirmPlayback(
    session: GuildLiveMusicSession,
    track: MusicTrack,
    streamUrl: string,
    seekSeconds = 0
  ): Promise<void> {
    const ffmpegBin = resolveFfmpegExecutable();
    if (!ffmpegBin) {
      throw new Error(
        'FFmpeg is not installed on this host, so live music audio streaming cannot start.'
      );
    }

    this.clearIdleTimer(session);
    this.killFfmpeg(session);

    const volPercent = this.manager.getState(session.guildId).volume;
    const volRatio = Math.max(0, Math.min(1.5, volPercent / 100)).toFixed(2);
    const headerStr = buildFfmpegHeaderString(track.streamHeaders);

    const ffmpegArgs: string[] = [
      '-reconnect',
      '1',
      '-reconnect_streamed',
      '1',
      '-reconnect_delay_max',
      '5',
      ...(headerStr ? ['-headers', headerStr] : []),
      ...(seekSeconds > 0 && !track.isLiveStream ? ['-ss', String(Math.floor(seekSeconds))] : []),
      '-i',
      streamUrl,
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
    session.ffmpegProc = proc;

    let errTail = '';
    proc.stderr?.on('data', (chunk: Buffer) => {
      errTail = (errTail + chunk.toString()).slice(-300);
    });

    const resource = createAudioResource(proc.stdout, {
      inputType: StreamType.OggOpus,
      inlineVolume: false,
    });
    session.currentResource = resource;

    // Wait strictly for AudioPlayerStatus.Playing before confirming playback started
    await new Promise<void>((resolve, reject) => {
      let settled = false;
      const cleanup = () => {
        clearTimeout(timer);
        session.player.off('error', onPlayerError);
        proc.off('error', onProcError);
        proc.off('exit', onProcExit);
      };

      const finishReject = (msg: string) => {
        if (settled) return;
        settled = true;
        cleanup();
        this.killFfmpeg(session);
        reject(new Error(msg));
      };

      const onPlayerError = (err: Error) => {
        finishReject(`Audio player failed: ${err.message}`);
      };
      const onProcError = (err: Error) => {
        finishReject(`FFmpeg process error: ${err.message}`);
      };
      const onProcExit = (code: number | null) => {
        if (!settled && code !== 0) {
          const detail = errTail.trim() ? `: ${errTail.trim()}` : '';
          finishReject(`Stream failed before playback started (FFmpeg code ${code ?? 'signal'})${detail}`);
        }
      };

      const timer = setTimeout(() => {
        finishReject('Audio stream timed out waiting for playback confirmation.');
      }, PLAYBACK_CONFIRM_TIMEOUT_MS);

      session.player.once('error', onPlayerError);
      proc.once('error', onProcError);
      proc.once('exit', onProcExit);

      session.player.play(resource);

      void entersState(session.player, AudioPlayerStatus.Playing, PLAYBACK_CONFIRM_TIMEOUT_MS)
        .then(() => {
          if (settled) return;
          settled = true;
          cleanup();
          session.trackStartedAtMs = Date.now();
          session.seekOffsetSeconds = seekSeconds;
          resolve();
        })
        .catch(() => {
          finishReject(
            errTail.trim()
              ? `Audio playback failed: ${errTail.trim()}`
              : 'Audio player did not confirm playback start in time.'
          );
        });
    });

    this.logger.info('CARDOSO MUSIC confirmed live Ogg/Opus playback in Discord Voice Channel', {
      guildId: session.guildId,
      title: track.title,
      source: track.source,
      sourceHost: track.sourceHost,
      volumePercent: volPercent,
    });
  }

  private async startTrackWithRetries(
    session: GuildLiveMusicSession,
    track: MusicTrack,
    seekSeconds = 0
  ): Promise<void> {
    const candidateUrls = Array.from(
      new Set([track.url, ...(track.fallbackUrls ?? [])].filter(Boolean))
    );

    let lastError: Error | null = null;
    // Bounded attempts across primary + mirror fallback + 1 transient retry (max 3 total attempts)
    for (let i = 0; i < Math.min(candidateUrls.length, 2); i++) {
      const targetUrl = candidateUrls[i]!;
      try {
        await this.spawnAndConfirmPlayback(session, track, targetUrl, seekSeconds);
        return;
      } catch (err) {
        lastError = err instanceof Error ? err : new Error(String(err));
      }
    }

    // One bounded retry on primary URL after brief backoff for transient network hiccups
    try {
      await new Promise((r) => setTimeout(r, 400));
      await this.spawnAndConfirmPlayback(session, track, candidateUrls[0]!, seekSeconds);
      return;
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
    }

    throw lastError ?? new Error('Unable to start audio playback.');
  }

  async playTrack(params: DiscordMusicJoinParams, track: MusicTrack): Promise<void> {
    const session = await this.ensureSession(params);
    session.suppressNextIdle = session.player.state.status !== AudioPlayerStatus.Idle;
    try {
      await this.startTrackWithRetries(session, track, 0);
      session.consecutiveFailures = 0;
    } catch (err) {
      session.suppressNextIdle = false;
      this.manager.rollbackTrackIfCurrent(params.guildId, track.id);
      throw err;
    }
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
    const current = this.manager.getInternalCurrentTrack(guildId);
    if (!session || !current) return;

    session.suppressNextIdle = true;
    const elapsedSec = current.isLiveStream
      ? 0
      : Math.max(0, Math.floor((Date.now() - session.trackStartedAtMs) / 1000) + session.seekOffsetSeconds);

    void this.startTrackWithRetries(session, current, elapsedSec).catch((err) => {
      this.logger.warn('Failed updating live volume filter', {
        guildId,
        reason: err instanceof Error ? err.message : String(err),
      });
    });
  }

  async skipGuild(guildId: string, nextTrack: MusicTrack | null): Promise<void> {
    const session = this.sessions.get(guildId);
    if (!session) return;

    session.suppressNextIdle = true;
    this.killFfmpeg(session);
    if (nextTrack) {
      await this.startTrackWithRetries(session, nextTrack, 0);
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
