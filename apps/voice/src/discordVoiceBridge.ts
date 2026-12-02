import { Readable } from 'node:stream';
import {
  AudioPlayerStatus,
  createAudioPlayer,
  createAudioResource,
  EndBehaviorType,
  entersState,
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
import type { VoicePlaybackSink, VoiceSessionManager } from './pipeline/voiceSessionManager.js';

export interface DiscordVoiceJoinParams {
  guildId: string;
  voiceChannelId: string;
  textChannelId: string;
  adapterCreator: DiscordGatewayAdapterCreator;
  autoListen?: boolean;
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

  async connectVoiceAi(params: DiscordVoiceJoinParams): Promise<{ consentNotice: string }> {
    const connection: VoiceConnection = joinVoiceChannel({
      channelId: params.voiceChannelId,
      guildId: params.guildId,
      adapterCreator: params.adapterCreator,
      selfDeaf: false,
      selfMute: false,
    });

    const player: AudioPlayer = createAudioPlayer({
      behaviors: {
        noSubscriber: NoSubscriberBehavior.Pause,
      },
    });
    connection.subscribe(player);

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
        // Pure-TS WAV -> 48kHz stereo PCM allows StreamType.Raw playback via opusscript (ZERO FFmpeg required!)
        const rawPcm48k = wavToPcm48kStereo(wavBuffer);
        const resource = rawPcm48k
          ? createAudioResource(Readable.from(rawPcm48k), {
              inputType: StreamType.Raw,
            })
          : createAudioResource(Readable.from(wavBuffer), {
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
    connection.receiver.speaking.on('start', (userId: string) => {
      const current = this.manager.getSession(params.guildId);
      if (
        !current ||
        !current.listeningPermitted ||
        current.muted ||
        current.speaking ||
        current.activeSpeakerUserId
      ) {
        return;
      }

      const opusStream = connection.receiver.subscribe(userId, {
        end: {
          behavior: EndBehaviorType.AfterSilence,
          duration: 750,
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

      opusStream.on('end', () => {
        decoder.delete();
        if (totalBytes < 96000) {
          // Ignore tiny mic clicks / breath blips (<0.5s)
          return;
        }
        const combinedPcm = Buffer.concat(pcmChunks);
        if (computePcm16Rms(combinedPcm) < 280) {
          // Ignore quiet background static / room noise so bot never speaks unprompted
          return;
        }
        void this.manager
          .processSpokenTurn({
            guildId: params.guildId,
            userId,
            pcm48kStereo: combinedPcm,
          })
          .then(async (turn) => {
            if (turn && params.onReplyText) {
              await params.onReplyText(`🎙️ <@${userId}>: _${turn.transcript}_\n💬 ${turn.reply}`);
            }
          })
          .catch((error) => {
            this.logger.warn('Voice turn processing failed', {
              guildId: params.guildId,
              error,
            });
          });
      });
    });

    return { consentNotice };
  }
}
