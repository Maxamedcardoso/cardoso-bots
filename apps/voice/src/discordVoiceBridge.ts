import { spawn } from 'node:child_process';
import { Readable } from 'node:stream';
import {
  AudioPlayerStatus,
  createAudioPlayer,
  createAudioResource,
  EndBehaviorType,
  entersState,
  getVoiceConnection,
  joinVoiceChannel,
  NoSubscriberBehavior,
  StreamType,
  VoiceConnectionStatus,
  type AudioPlayer,
  type VoiceConnection,
} from '@discordjs/voice';
import type { StructuredLogger } from '@cardoso/database';
import type { DiscordGatewayAdapterCreator } from '@discordjs/voice';
import OpusScript from 'opusscript';
import { computePcm16Rms, wavToPcm48kStereo } from './audio/pcmWav.js';
import { resolveFfmpegExecutable } from './music/discordMusicPlayer.js';
import type { VoicePlaybackSink, VoiceSessionManager } from './pipeline/voiceSessionManager.js';

export interface DiscordVoiceJoinParams {
  guildId: string;
  voiceChannelId: string;
  textChannelId: string;
  adapterCreator: DiscordGatewayAdapterCreator;
  autoListen?: boolean;
  /** Keep voice call purely voice-first without spamming text chat on every turn (default: false) */
  postTranscriptsToChat?: boolean;
  onReplyText?: (text: string) => Promise<void>;
}

/**
 * Live @discordjs/voice bridge connecting Discord Voice Channels to the
 * single-speaker VoiceSessionManager with clean disconnect recovery and Opus decoding.
 */
export class DiscordVoiceBridge {
  private readonly manager: VoiceSessionManager;
  private readonly logger: StructuredLogger;

  constructor(manager: VoiceSessionManager, logger: StructuredLogger) {
    this.manager = manager;
    this.logger = logger;
  }

  private async establishReadyConnection(params: DiscordVoiceJoinParams): Promise<VoiceConnection> {
    // Always clean up any previous/stale session or ghost voice connection first
    let hadExisting = false;
    if (this.manager.hasActiveSession(params.guildId)) {
      this.manager.leaveSession(params.guildId);
      hadExisting = true;
    }
    const existingConn = getVoiceConnection(params.guildId);
    if (existingConn) {
      try {
        existingConn.destroy();
      } catch {
        // Already destroyed
      }
      hadExisting = true;
    }
    if (hadExisting) {
      await new Promise((r) => setTimeout(r, 350));
    }

    const attempts = [12_000, 15_000];
    let lastError: unknown = null;

    for (let attemptIdx = 0; attemptIdx < attempts.length; attemptIdx++) {
      const timeoutMs = attempts[attemptIdx]!;
      const connection: VoiceConnection = joinVoiceChannel({
        channelId: params.voiceChannelId,
        guildId: params.guildId,
        adapterCreator: params.adapterCreator,
        selfDeaf: false,
        selfMute: false,
      });

      connection.on('stateChange', (oldState, newState) => {
        this.logger.info('Discord Voice state transition', {
          guildId: params.guildId,
          from: oldState.status,
          to: newState.status,
          attempt: attemptIdx + 1,
        });
      });

      connection.on('error', (error) => {
        this.logger.warn('Discord voice connection error', {
          guildId: params.guildId,
          reason: error.message,
        });
      });

      try {
        await entersState(connection, VoiceConnectionStatus.Ready, timeoutMs);
        this.logger.info('Discord Voice connection Ready (DAVE E2EE handshake complete)', {
          guildId: params.guildId,
          voiceChannelId: params.voiceChannelId,
          attempt: attemptIdx + 1,
        });
        return connection;
      } catch (error) {
        lastError = error;
        this.logger.warn('Discord Voice handshake attempt timed out, resetting connection', {
          guildId: params.guildId,
          attempt: attemptIdx + 1,
          status: connection.state.status,
        });
        try {
          connection.destroy();
        } catch {
          // Ignore
        }
        if (attemptIdx < attempts.length - 1) {
          await new Promise((r) => setTimeout(r, 600));
        }
      }
    }

    throw new Error(
      `Voice call handshake failed after retry (check internet/UDP firewall and try /join again): ${
        lastError instanceof Error ? lastError.message : 'timeout'
      }`
    );
  }

  async connectVoiceAi(params: DiscordVoiceJoinParams): Promise<{ consentNotice: string }> {
    const connection = await this.establishReadyConnection(params);

    const player: AudioPlayer = createAudioPlayer({
      behaviors: {
        noSubscriber: NoSubscriberBehavior.Pause,
      },
    });
    connection.subscribe(player);

    player.on('error', (error) => {
      this.logger.warn('Discord voice audio player error', {
        guildId: params.guildId,
        reason: error.message,
      });
    });

    // Graceful reconnect / disconnect recovery
    connection.on(VoiceConnectionStatus.Disconnected, async () => {
      try {
        await Promise.race([
          entersState(connection, VoiceConnectionStatus.Signalling, 5_000),
          entersState(connection, VoiceConnectionStatus.Connecting, 5_000),
        ]);
      } catch {
        this.logger.warn('Discord voice connection lost permanently, cleaning up session', {
          guildId: params.guildId,
        });
        this.manager.leaveSession(params.guildId);
      }
    });

    const sink: VoicePlaybackSink = {
      playWav: async (wavBuffer: Buffer) => {
        const ffmpegBin = resolveFfmpegExecutable();
        if (ffmpegBin) {
          // Encode WAV directly to Ogg/Opus via FFmpeg libopus (zero @discordjs/opus addon required!)
          const proc = spawn(
            ffmpegBin,
            [
              '-i',
              'pipe:0',
              '-loglevel',
              'error',
              '-c:a',
              'libopus',
              '-b:a',
              '64k',
              '-ar',
              '48000',
              '-ac',
              '2',
              '-f',
              'ogg',
              'pipe:1',
            ],
            { stdio: ['pipe', 'pipe', 'ignore'] }
          );
          proc.stdin.on('error', () => undefined);
          proc.stdin.end(wavBuffer);
          const resource = createAudioResource(proc.stdout, {
            inputType: StreamType.OggOpus,
            inlineVolume: false,
          });
          player.play(resource);
          await entersState(player, AudioPlayerStatus.Playing, 5_000).catch(() => undefined);
          await entersState(player, AudioPlayerStatus.Idle, 60_000).catch(() => undefined);
          try {
            proc.kill('SIGKILL');
          } catch {
            // already exited
          }
          return;
        }

        // Pure-TS fallback if FFmpeg is unavailable
        const rawPcm48k = wavToPcm48kStereo(wavBuffer);
        const resource = rawPcm48k
          ? createAudioResource(Readable.from([rawPcm48k]), {
              inputType: StreamType.Raw,
            })
          : createAudioResource(Readable.from([wavBuffer]), {
              inputType: StreamType.Arbitrary,
            });
        player.play(resource);
        await entersState(player, AudioPlayerStatus.Playing, 5_000).catch(() => undefined);
        await entersState(player, AudioPlayerStatus.Idle, 60_000).catch(() => undefined);
      },
      stopPlayback: () => {
        player.stop(true);
      },
      destroy: () => {
        player.stop(true);
        try {
          connection.destroy();
        } catch {
          // Already destroyed
        }
      },
    };

    const { consentNotice } = this.manager.joinSession({
      guildId: params.guildId,
      voiceChannelId: params.voiceChannelId,
      textChannelId: params.textChannelId,
      sink,
      autoListen: params.autoListen,
    });

    // Attach single-speaker receiver gated strictly by explicit consent, listeningPermitted, and noise gate
    const activeSubscriptions = new Set<string>();
    connection.receiver.speaking.on('start', (userId: string) => {
      const current = this.manager.getSession(params.guildId);
      if (
        !current ||
        !current.listeningPermitted ||
        current.muted ||
        current.speaking ||
        current.activeSpeakerUserId ||
        activeSubscriptions.has(userId)
      ) {
        return;
      }

      activeSubscriptions.add(userId);
      const opusStream = connection.receiver.subscribe(userId, {
        end: {
          behavior: EndBehaviorType.AfterSilence,
          duration: 550,
        },
      });

      const decoder = new OpusScript(48000, 2, OpusScript.Application.AUDIO);
      const pcmChunks: Buffer[] = [];
      let totalBytes = 0;
      const MAX_TURN_BYTES = 48000 * 2 * 2 * 12; // Cap single utterance to 12 seconds (~2.3 MB) for 8GB RAM safety

      opusStream.on('data', (packet: Buffer) => {
        if (totalBytes >= MAX_TURN_BYTES) return;
        try {
          const decoded = Buffer.from(decoder.decode(packet));
          pcmChunks.push(decoded);
          totalBytes += decoded.length;
        } catch {
          // Ignore malformed UDP audio frames
        }
      });

      const cleanupAndProcess = () => {
        activeSubscriptions.delete(userId);
        try {
          decoder.delete();
        } catch {
          // Already deleted
        }
        if (totalBytes < 38400) {
          // Ignore tiny mic clicks (<0.20s) while keeping short words like "Asc"
          return;
        }
        const combinedPcm = Buffer.concat(pcmChunks);
        const rms = computePcm16Rms(combinedPcm);
        if (rms < 120) {
          // Ignore silent room static so bot never speaks unprompted
          return;
        }
        this.logger.info('Captured Discord voice utterance', {
          guildId: params.guildId,
          userId,
          bytes: totalBytes,
          rms: Math.round(rms),
        });
        void this.manager
          .processSpokenTurn({
            guildId: params.guildId,
            userId,
            pcm48kStereo: combinedPcm,
          })
          .then(async (turn) => {
            if (turn) {
              this.logger.info('Completed Discord voice turn', {
                guildId: params.guildId,
                userId,
                lang: turn.detectedLanguage,
                ttsEngine: turn.ttsEngine,
              });
              if (params.postTranscriptsToChat && params.onReplyText) {
                await params.onReplyText(`🎙️ <@${userId}>: _${turn.transcript}_\n💬 ${turn.reply}`);
              }
            }
          })
          .catch((error) => {
            this.logger.warn('Voice turn processing failed', {
              guildId: params.guildId,
              reason: error instanceof Error ? error.message : String(error),
            });
          });
      };

      opusStream.once('end', cleanupAndProcess);
      opusStream.once('error', (err) => {
        activeSubscriptions.delete(userId);
        try {
          decoder.delete();
        } catch {
          // Ignore
        }
        this.logger.warn('Discord opus receive stream error', {
          guildId: params.guildId,
          reason: err.message,
        });
      });
    });

    // Transmit a short greeting (or 200ms silence fallback) right after Ready so Discord
    // opens the full-duplex UDP receive stream and everyone hears CARDOSO join!
    void (async () => {
      const spoke = params.autoListen
        ? await this.manager.speakDirectPhrase(
            params.guildId,
            'Assalamu calaykum walaal! Cardoso waa diyaar.',
            'so'
          )
        : false;
      if (!spoke) {
        try {
          const silence = createAudioResource(Readable.from([Buffer.alloc(38400)]), {
            inputType: StreamType.Raw,
          });
          player.play(silence);
        } catch {
          // Best-effort UDP receive opener
        }
      }
    })();

    return { consentNotice };
  }
}
