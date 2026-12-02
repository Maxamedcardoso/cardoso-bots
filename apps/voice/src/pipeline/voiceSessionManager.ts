import type { CentralAiEngine } from '@cardoso/ai';
import { createLogger, type StructuredLogger } from '@cardoso/database';
import type { AiLanguageCode, AiPersonalityId } from '@cardoso/shared';
import { pcm48kStereoToWav16kMono } from '../audio/pcmWav.js';
import type { SpeechToTextAdapter } from '../stt/whisperAdapter.js';
import type { TextToSpeechAdapter } from '../tts/piperAdapter.js';

export interface VoicePlaybackSink {
  playWav(wavBuffer: Buffer): Promise<void>;
  stopPlayback(): void;
  destroy(): void;
}

export interface GuildVoiceSessionState {
  guildId: string;
  voiceChannelId: string;
  textChannelId: string;
  consentAnnounced: boolean;
  listeningPermitted: boolean;
  muted: boolean;
  storeAudioRecordings: false; // Strictly false by default (no secret recording / no default storage)
  activeSpeakerUserId: string | null;
  speaking: boolean;
  joinedAt: string;
  lastActivityAt: string;
  sink?: VoicePlaybackSink;
}

export interface VoiceTurnResult {
  transcript: string;
  reply: string;
  detectedLanguage: AiLanguageCode;
  providerName: string;
  ttsEngine: string;
  audioBytesPlayed: number;
  storedRecording: false;
}

export interface VoiceSessionManagerOptions {
  aiEngine: CentralAiEngine;
  sttAdapter: SpeechToTextAdapter;
  ttsAdapters: TextToSpeechAdapter[];
  logger?: StructuredLogger;
}

export class VoiceSessionManager {
  private readonly sessions = new Map<string, GuildVoiceSessionState>();
  private readonly aiEngine: CentralAiEngine;
  private readonly sttAdapter: SpeechToTextAdapter;
  private readonly ttsAdapters: TextToSpeechAdapter[];
  private readonly logger: StructuredLogger;

  constructor(options: VoiceSessionManagerOptions) {
    this.aiEngine = options.aiEngine;
    this.sttAdapter = options.sttAdapter;
    this.ttsAdapters = options.ttsAdapters;
    this.logger = options.logger ?? createLogger('cardoso-voice-pipeline');
  }

  hasActiveSession(guildId: string): boolean {
    return this.sessions.has(guildId);
  }

  getSession(guildId: string): Omit<GuildVoiceSessionState, 'sink'> | null {
    const session = this.sessions.get(guildId);
    if (!session) return null;
    const { sink: _sink, ...publicState } = session;
    return publicState;
  }

  /**
   * Joins a voice channel in idle/consent-safe mode (listeningPermitted: false until explicitly enabled).
   */
  joinSession(input: {
    guildId: string;
    voiceChannelId: string;
    textChannelId: string;
    sink?: VoicePlaybackSink;
  }): { session: Omit<GuildVoiceSessionState, 'sink'>; consentNotice: string } {
    const existing = this.sessions.get(input.guildId);
    if (existing) {
      existing.sink?.destroy();
    }

    const now = new Date().toISOString();
    const state: GuildVoiceSessionState = {
      guildId: input.guildId,
      voiceChannelId: input.voiceChannelId,
      textChannelId: input.textChannelId,
      consentAnnounced: true,
      listeningPermitted: false, // Never secretly listens upon join
      muted: false,
      storeAudioRecordings: false,
      activeSpeakerUserId: null,
      speaking: false,
      joinedAt: now,
      lastActivityAt: now,
      sink: input.sink,
    };

    this.sessions.set(input.guildId, state);
    this.logger.info('Voice AI joined channel with visible consent notice', {
      guildId: input.guildId,
      voiceChannelId: input.voiceChannelId,
      listeningPermitted: false,
    });

    const consentNotice = [
      `🎙️ **CARDOSO VOICE AI — Consent & Privacy Notice**`,
      `• Joined <#${input.voiceChannelId}> in **Single-Speaker MVP Mode**.`,
      `• **Listening is currently OFF.** A moderator must explicitly run \`/voice listen enabled:true\` to permit speech capture.`,
      `• **Zero Secret Recording:** Voice audio is processed transiently in memory only and is **never saved to disk by default**.`,
      `• Instant controls: \`/voice stop\` (halt speech), \`/voice mute\` (pause listening), \`/voice leave\` (disconnect).`,
    ].join('\n');

    return {
      session: this.getSession(input.guildId)!,
      consentNotice,
    };
  }

  setListening(guildId: string, permitted: boolean): Omit<GuildVoiceSessionState, 'sink'> {
    const session = this.sessions.get(guildId);
    if (!session) {
      throw new Error('CARDOSO VOICE AI is not currently in a voice channel in this server.');
    }
    session.listeningPermitted = permitted;
    if (permitted) {
      session.muted = false;
    }
    session.lastActivityAt = new Date().toISOString();
    this.logger.info('Updated voice listening permission', {
      guildId,
      listeningPermitted: permitted,
    });
    return this.getSession(guildId)!;
  }

  setMuted(guildId: string, muted: boolean): Omit<GuildVoiceSessionState, 'sink'> {
    const session = this.sessions.get(guildId);
    if (!session) {
      throw new Error('CARDOSO VOICE AI is not currently in a voice channel in this server.');
    }
    session.muted = muted;
    if (muted) {
      session.listeningPermitted = false;
    }
    session.lastActivityAt = new Date().toISOString();
    return this.getSession(guildId)!;
  }

  stopSpeaking(guildId: string): boolean {
    const session = this.sessions.get(guildId);
    if (!session) return false;
    session.sink?.stopPlayback();
    session.speaking = false;
    session.lastActivityAt = new Date().toISOString();
    this.logger.info('Stopped active voice playback', { guildId });
    return true;
  }

  leaveSession(guildId: string): boolean {
    const session = this.sessions.get(guildId);
    if (!session) return false;
    session.sink?.stopPlayback();
    session.sink?.destroy();
    this.sessions.delete(guildId);
    this.logger.info('Voice AI left channel and cleared transient state', { guildId });
    return true;
  }

  /**
   * Executes the complete single-speaker Voice AI conversation loop:
   * PCM Audio Capture -> 16kHz Mono WAV -> Whisper.cpp STT -> Central AI Engine -> Piper TTS -> Voice Playback.
   */
  async processSpokenTurn(input: {
    guildId: string;
    userId: string;
    pcm48kStereo: Buffer;
    personality?: AiPersonalityId;
  }): Promise<VoiceTurnResult | null> {
    const session = this.sessions.get(input.guildId);
    if (!session) {
      throw new Error('No active voice session in this server.');
    }

    if (!session.consentAnnounced || !session.listeningPermitted || session.muted) {
      throw new Error(
        'Listening is not permitted right now. Consent notice and `/voice listen enabled:true` are required.'
      );
    }

    // Single-speaker MVP turn lock: ignore overlapping speakers cleanly until current turn completes
    if (session.activeSpeakerUserId && session.activeSpeakerUserId !== input.userId) {
      this.logger.debug('Ignoring overlapping speaker in single-speaker MVP mode', {
        guildId: input.guildId,
        activeSpeaker: session.activeSpeakerUserId,
        ignoredSpeaker: input.userId,
      });
      return null;
    }

    session.activeSpeakerUserId = input.userId;
    session.lastActivityAt = new Date().toISOString();

    try {
      const wavBuffer = pcm48kStereoToWav16kMono(input.pcm48kStereo);
      const stt = await this.sttAdapter.transcribeWav(wavBuffer);
      const transcript = stt.transcript.trim();

      if (!transcript) {
        return null;
      }

      const ai = await this.aiEngine.chat({
        prompt: transcript,
        userId: input.userId,
        guildId: input.guildId,
        personality: input.personality ?? 'community',
      });

      const tts = await this.synthesizeWithFallback(ai.reply);
      session.speaking = true;
      try {
        if (session.sink) {
          await session.sink.playWav(tts.wavBuffer);
        }
      } finally {
        session.speaking = false;
      }

      return {
        transcript,
        reply: ai.reply,
        detectedLanguage: ai.detectedLanguage,
        providerName: ai.providerName,
        ttsEngine: tts.engine,
        audioBytesPlayed: tts.wavBuffer.length,
        storedRecording: false,
      };
    } finally {
      if (this.sessions.get(input.guildId)?.activeSpeakerUserId === input.userId) {
        session.activeSpeakerUserId = null;
      }
    }
  }

  /**
   * Direct text-to-voice turn (`/voice ask`) testing Central AI Engine -> TTS -> Discord Voice Playback
   * without requiring microphone Whisper capture first.
   */
  async speakTextTurn(input: {
    guildId: string;
    userId: string;
    prompt: string;
    personality?: AiPersonalityId;
  }): Promise<VoiceTurnResult> {
    const session = this.sessions.get(input.guildId);
    if (!session) {
      throw new Error('Join a voice channel first with `/voice join`.');
    }

    const ai = await this.aiEngine.chat({
      prompt: input.prompt,
      userId: input.userId,
      guildId: input.guildId,
      personality: input.personality ?? 'community',
    });

    let ttsEngine = 'text-only-fallback';
    let audioBytesPlayed = 0;

    try {
      const tts = await this.synthesizeWithFallback(ai.reply);
      ttsEngine = tts.engine;
      audioBytesPlayed = tts.wavBuffer.length;

      session.speaking = true;
      try {
        if (session.sink) {
          await session.sink.playWav(tts.wavBuffer);
        }
      } finally {
        session.speaking = false;
      }
    } catch (error) {
      this.logger.warn('TTS playback skipped (TTS binary not yet configured)', {
        guildId: input.guildId,
        reason: error instanceof Error ? error.message : 'TTS unavailable',
      });
    }

    session.lastActivityAt = new Date().toISOString();
    return {
      transcript: input.prompt,
      reply: ai.reply,
      detectedLanguage: ai.detectedLanguage,
      providerName: ai.providerName,
      ttsEngine,
      audioBytesPlayed,
      storedRecording: false,
    };
  }

  private async synthesizeWithFallback(text: string): Promise<{ wavBuffer: Buffer; engine: string }> {
    const configured = this.ttsAdapters.filter((a) => a.isConfigured());
    if (configured.length === 0) {
      throw new Error('No TTS engine configured. Set PIPER_TTS_PATH and PIPER_VOICE_MODEL_PATH in .env.');
    }

    const errors: string[] = [];
    for (const adapter of configured) {
      try {
        const res = await adapter.synthesizeWav(text);
        return { wavBuffer: res.wavBuffer, engine: res.engine };
      } catch (err) {
        errors.push(`${adapter.name}: ${err instanceof Error ? err.message : 'error'}`);
      }
    }

    throw new Error(`TTS synthesis unavailable (${errors.join(' | ')})`);
  }
}
