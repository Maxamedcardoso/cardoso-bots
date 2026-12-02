import type { CentralAiEngine } from '@cardoso/ai';
import { createLogger, type StructuredLogger } from '@cardoso/database';
import type { AiLanguageCode, AiPersonalityId } from '@cardoso/shared';
import { pcm48kStereoToWav16kMono, trimPcm48kStereoSilence } from '../audio/pcmWav.js';
import {
  isNoiseOrHallucinationTranscript,
  type SpeechToTextAdapter,
} from '../stt/whisperAdapter.js';
import type { TextToSpeechAdapter } from '../tts/piperAdapter.js';

function splitIntoSpokenChunks(reply: string): string[] {
  const cleaned = reply.replace(/\s+/g, ' ').trim();
  if (!cleaned) return [];
  const sentences = cleaned
    .split(/(?<=[.!?؟])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (sentences.length <= 1) return [cleaned];
  // Cap at 3 concise chunks for fast pipelined voice synthesis
  if (sentences.length <= 3) return sentences;
  return [sentences[0]!, sentences[1]!, sentences.slice(2).join(' ')];
}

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
  recentTurns: Array<{ speaker: string; said: string; reply: string }>;
  sink?: VoicePlaybackSink;
}

export type PublicVoiceSessionState = Omit<GuildVoiceSessionState, 'sink' | 'recentTurns'>;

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
  sttAdapter?: SpeechToTextAdapter;
  sttAdapters?: SpeechToTextAdapter[];
  ttsAdapters: TextToSpeechAdapter[];
  logger?: StructuredLogger;
}

export class VoiceSessionManager {
  private readonly sessions = new Map<string, GuildVoiceSessionState>();
  private readonly aiEngine: CentralAiEngine;
  private readonly sttAdapters: SpeechToTextAdapter[];
  private readonly ttsAdapters: TextToSpeechAdapter[];
  private readonly adapterCooldownUntil = new Map<string, number>();
  private readonly logger: StructuredLogger;

  constructor(options: VoiceSessionManagerOptions) {
    this.aiEngine = options.aiEngine;
    this.sttAdapters =
      options.sttAdapters && options.sttAdapters.length > 0
        ? options.sttAdapters
        : options.sttAdapter
          ? [options.sttAdapter]
          : [];
    this.ttsAdapters = options.ttsAdapters;
    this.logger = options.logger ?? createLogger('cardoso-voice-pipeline');
  }

  hasActiveSession(guildId: string): boolean {
    return this.sessions.has(guildId);
  }

  getSession(guildId: string): PublicVoiceSessionState | null {
    const session = this.sessions.get(guildId);
    if (!session) return null;
    const { sink: _sink, recentTurns: _recentTurns, ...publicState } = session;
    return publicState;
  }

  /**
   * Joins a voice channel with a visible consent notice.
   * Defaults to listeningPermitted: false unless `autoListen: true` is explicitly passed via `/join`.
   */
  joinSession(input: {
    guildId: string;
    voiceChannelId: string;
    textChannelId: string;
    sink?: VoicePlaybackSink;
    autoListen?: boolean;
  }): { session: PublicVoiceSessionState; consentNotice: string } {
    const existing = this.sessions.get(input.guildId);
    if (existing) {
      existing.sink?.destroy();
    }

    const listeningNow = Boolean(input.autoListen);
    const now = new Date().toISOString();
    const state: GuildVoiceSessionState = {
      guildId: input.guildId,
      voiceChannelId: input.voiceChannelId,
      textChannelId: input.textChannelId,
      consentAnnounced: true,
      listeningPermitted: listeningNow,
      muted: false,
      storeAudioRecordings: false,
      activeSpeakerUserId: null,
      speaking: false,
      joinedAt: now,
      lastActivityAt: now,
      recentTurns: [],
      sink: input.sink,
    };

    this.sessions.set(input.guildId, state);
    this.logger.info('Voice AI joined channel with visible consent notice', {
      guildId: input.guildId,
      voiceChannelId: input.voiceChannelId,
      listeningPermitted: listeningNow,
    });

    const consentNotice = listeningNow
      ? [
          `🎙️ **CARDOSO VOICE AI — Live in <#${input.voiceChannelId}>**`,
          `• **Listening is ACTIVE** — anyone in the call can speak clearly and CARDOSO will reply in voice!`,
          `• **Zero Secret Recording:** Audio is processed transiently in memory only and **never saved**.`,
          `• Instant controls for everyone: \`/voice mute\` (pause), \`/voice stop\` (stop talking), \`/leave\` (exit call).`,
        ].join('\n')
      : [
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

  setListening(guildId: string, permitted: boolean): PublicVoiceSessionState {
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

  setMuted(guildId: string, muted: boolean): PublicVoiceSessionState {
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

    // Never interrupt itself or process echo while currently speaking
    if (session.speaking) {
      return null;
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
      const trimmedPcm = trimPcm48kStereoSilence(input.pcm48kStereo);
      const wavBuffer = pcm48kStereoToWav16kMono(trimmedPcm);
      const stt = await this.transcribeWithFallback(wavBuffer);
      const transcript = stt.transcript.trim();

      if (!transcript || isNoiseOrHallucinationTranscript(transcript)) {
        return null;
      }

      const recentContext =
        session.recentTurns.length > 0
          ? `Recent voice call context: ${session.recentTurns
              .slice(-6)
              .map((t) => `[User: "${t.said}" -> Cardoso: "${t.reply}"]`)
              .join(' ')}`
          : '';

      const extraSystemInstruction = [
        'NATURAL LIVE VOICE CALL MODE (like two close friends talking smoothly on a call):',
        'Understand minor speech-to-text transcription typos effortlessly (especially Somali, Arabic, and English).',
        'CRITICAL SPOKEN VOICE RULE: NEVER use text-chat abbreviations like "wcs", "asc", "alx", "sxb", "wll", "fcn", "kwrn" because TTS reads them letter-by-letter! ALWAYS write full, warm, natural spoken words like "Wa calaykum salaam walaal", "Alhamdulillah", "saaxiib", "fiican".',
        'Keep every voice reply warm, genuinely smart, witty, and human — 1 to 2 crisp spoken sentences (8–22 words) with natural flow and zero markdown, bullet lists, or emojis.',
        recentContext,
      ]
        .filter(Boolean)
        .join(' ');

      const ai = await this.aiEngine.chat({
        prompt: transcript,
        userId: input.userId,
        guildId: input.guildId,
        personality: input.personality ?? 'community',
        extraSystemInstruction,
      });

      // Keep strictly transient RAM-only in-call context (auto-cleared on /leave, never persisted)
      session.recentTurns.push({ speaker: input.userId, said: transcript, reply: ai.reply });
      if (session.recentTurns.length > 8) {
        session.recentTurns.shift();
      }

      // Sentence-level parallel pipelined TTS: synthesize chunks concurrently and play chunk 1 the instant it arrives!
      const chunks = splitIntoSpokenChunks(ai.reply);
      const ttsPromises = chunks.map((chunk) =>
        this.synthesizeWithFallback(chunk, ai.detectedLanguage)
      );

      let ttsEngine = 'unknown';
      let audioBytesPlayed = 0;

      session.speaking = true;
      try {
        for (const ttsPromise of ttsPromises) {
          const tts = await ttsPromise;
          ttsEngine = tts.engine;
          audioBytesPlayed += tts.wavBuffer.length;
          if (session.sink && session.speaking) {
            await session.sink.playWav(tts.wavBuffer);
          }
        }
      } finally {
        session.speaking = false;
      }

      return {
        transcript,
        reply: ai.reply,
        detectedLanguage: ai.detectedLanguage,
        providerName: ai.providerName,
        ttsEngine,
        audioBytesPlayed,
        storedRecording: false,
      };
    } finally {
      if (this.sessions.get(input.guildId)?.activeSpeakerUserId === input.userId) {
        session.activeSpeakerUserId = null;
      }
    }
  }

  /**
   * Speaks a short direct phrase (e.g. welcome greeting on /join) through TTS -> Discord voice sink.
   * Also opens Discord's duplex UDP receive pipe immediately after VoiceConnectionStatus.Ready.
   */
  async speakDirectPhrase(
    guildId: string,
    phrase: string,
    language?: AiLanguageCode
  ): Promise<boolean> {
    const session = this.sessions.get(guildId);
    if (!session || !session.sink) return false;
    try {
      const tts = await this.synthesizeWithFallback(phrase, language);
      session.speaking = true;
      try {
        await session.sink.playWav(tts.wavBuffer);
      } finally {
        session.speaking = false;
      }
      return true;
    } catch (error) {
      this.logger.warn('Direct voice phrase skipped', {
        guildId,
        reason: error instanceof Error ? error.message : 'TTS unavailable',
      });
      return false;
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
      const tts = await this.synthesizeWithFallback(ai.reply, ai.detectedLanguage);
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

  private async transcribeWithFallback(
    wavBuffer: Buffer
  ): Promise<{ transcript: string; engine: string }> {
    const configured = this.sttAdapters.filter((a) => a.isConfigured());
    if (configured.length === 0) {
      throw new Error(
        'No STT engine configured. Set GROQ_API_KEY (free Whisper Turbo) or WHISPER_CPP_PATH + WHISPER_MODEL_PATH in .env.'
      );
    }

    const now = Date.now();
    const healthy = configured.filter((a) => (this.adapterCooldownUntil.get(`stt:${a.name}`) ?? 0) <= now);
    const ordered = healthy.length > 0 ? healthy : configured;

    const errors: string[] = [];
    for (const adapter of ordered) {
      try {
        const res = await adapter.transcribeWav(wavBuffer);
        this.adapterCooldownUntil.delete(`stt:${adapter.name}`);
        return { transcript: res.transcript, engine: res.engine };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'error';
        if (/(HTTP 400|HTTP 401|HTTP 403|HTTP 404)/i.test(msg)) {
          this.adapterCooldownUntil.set(`stt:${adapter.name}`, Date.now() + 10 * 60_000);
        }
        errors.push(`${adapter.name}: ${msg}`);
      }
    }

    throw new Error(`Speech-to-Text unavailable (${errors.join(' | ')})`);
  }

  private async synthesizeWithFallback(
    text: string,
    language?: AiLanguageCode
  ): Promise<{ wavBuffer: Buffer; engine: string }> {
    const configured = this.ttsAdapters.filter((a) => a.isConfigured());
    if (configured.length === 0) {
      throw new Error('No TTS engine configured. Set PIPER_TTS_PATH and PIPER_VOICE_MODEL_PATH in .env.');
    }

    const now = Date.now();
    const healthy = configured.filter((a) => (this.adapterCooldownUntil.get(`tts:${a.name}`) ?? 0) <= now);
    const ordered = healthy.length > 0 ? healthy : configured;

    const errors: string[] = [];
    for (const adapter of ordered) {
      try {
        const res = await adapter.synthesizeWav(text, language);
        this.adapterCooldownUntil.delete(`tts:${adapter.name}`);
        return { wavBuffer: res.wavBuffer, engine: res.engine };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'error';
        if (/(HTTP 400|HTTP 401|HTTP 403|HTTP 404)/i.test(msg)) {
          this.adapterCooldownUntil.set(`tts:${adapter.name}`, Date.now() + 10 * 60_000);
        }
        errors.push(`${adapter.name}: ${msg}`);
      }
    }

    throw new Error(`TTS synthesis unavailable (${errors.join(' | ')})`);
  }
}
