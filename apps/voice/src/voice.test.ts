import { CentralAiEngine, type AiProviderAdapter } from '@cardoso/ai';
import { createLogger } from '@cardoso/database';
import { describe, expect, it } from 'vitest';
import {
  buildSurahAudioUrl,
  computePcm16Rms,
  expandSpokenText,
  findQuranSurah,
  formatDuration,
  isNoiseOrHallucinationTranscript,
  MusicQueueManager,
  pcm48kStereoToWav16kMono,
  QURAN_RECITERS,
  QURAN_SURAHS,
  RADIO_PRESETS,
  resolveMusicInput,
  validateAuthorizedAudioSource,
  VoiceSessionManager,
  wavToPcm48kStereo,
  type SpeechToTextAdapter,
  type TextToSpeechAdapter,
  type VoicePlaybackSink,
} from './index.js';

function createTestAiEngine(): CentralAiEngine {
  const provider: AiProviderAdapter = {
    name: 'mock-gemini-voice',
    kind: 'gemini-free',
    model: 'gemini-2.5-flash',
    isConfigured: () => true,
    checkHealth: async () => ({
      name: 'mock-gemini-voice',
      kind: 'gemini-free',
      model: 'gemini-2.5-flash',
      configured: true,
      reachable: true,
      note: 'mock',
    }),
    generate: async () => ({
      text: 'Waan ku maqlay walaal! Sideen kuu caawin karaa?',
    }),
  };

  return new CentralAiEngine({
    providers: [provider],
    logger: createLogger('voice-ai-test', { minLevel: 'error' }),
  });
}

describe('@cardoso/voice Phase 5 Voice AI Pipeline & Copyright-Compliant Music', () => {
  it('converts Discord 48kHz stereo PCM into a valid 16kHz mono RIFF/WAVE buffer and resamples WAV back to 48kHz PCM with noise filtering', () => {
    // 1 second of 48kHz stereo 16-bit PCM = 48000 * 4 bytes = 192000 bytes
    const pcm = Buffer.alloc(192000);
    expect(computePcm16Rms(pcm)).toBe(0);
    const wav = pcm48kStereoToWav16kMono(pcm);

    expect(wav.toString('ascii', 0, 4)).toBe('RIFF');
    expect(wav.toString('ascii', 8, 12)).toBe('WAVE');
    expect(wav.readUInt16LE(22)).toBe(1); // Mono
    expect(wav.readUInt32LE(24)).toBe(16000); // 16kHz
    expect(wav.length).toBe(44 + 16000 * 2);

    // Pure-TS WAV -> 48kHz stereo PCM works with zero FFmpeg
    const roundtripPcm = wavToPcm48kStereo(wav);
    expect(roundtripPcm).not.toBeNull();
    expect(roundtripPcm?.length).toBe(192000);

    // Anti-hallucination filter blocks silence artifacts & accepts real speech
    expect(isNoiseOrHallucinationTranscript('[BLANK_AUDIO]')).toBe(true);
    expect(isNoiseOrHallucinationTranscript('Thank you for watching.')).toBe(true);
    expect(isNoiseOrHallucinationTranscript('Asc walaal sidee tahay?')).toBe(false);

    // Spoken text expansion prevents TTS from reading Somali chat shorthand letter-by-letter
    expect(expandSpokenText('Wcs sxb, alx waan fcn!')).toBe(
      'Wa calaykum salaam saaxiib, Alhamdulillah waan fiican!'
    );
  });

  it('enforces visible consent, explicit listening permission, single-speaker pipeline, and stop/leave controls', async () => {
    let playedBytes = 0;
    let stopCalled = 0;
    let destroyCalled = 0;

    const sink: VoicePlaybackSink = {
      playWav: async (buf) => {
        playedBytes = buf.length;
      },
      stopPlayback: () => {
        stopCalled += 1;
      },
      destroy: () => {
        destroyCalled += 1;
      },
    };

    const sttStub: SpeechToTextAdapter = {
      name: 'whisper.cpp-stub',
      isConfigured: () => true,
      transcribeWav: async () => ({
        transcript: 'Asc walaal sidee tahay maanta?',
        engine: 'whisper.cpp-stub',
        durationMs: 42,
      }),
    };

    const ttsStub: TextToSpeechAdapter = {
      name: 'piper-tts-stub',
      isConfigured: () => true,
      synthesizeWav: async () => ({
        wavBuffer: Buffer.from('RIFF....WAVEfakeaudio'),
        engine: 'piper-tts-stub',
        durationMs: 18,
      }),
    };

    const manager = new VoiceSessionManager({
      aiEngine: createTestAiEngine(),
      sttAdapter: sttStub,
      ttsAdapters: [ttsStub],
      logger: createLogger('voice-mgr-test', { minLevel: 'error' }),
    });

    // 1. Join announces visible consent notice & starts with listening OFF
    const joined = manager.joinSession({
      guildId: 'guild-v1',
      voiceChannelId: 'vc-100',
      textChannelId: 'tc-100',
      sink,
    });
    expect(joined.consentNotice).toContain('Zero Secret Recording');
    expect(joined.session.listeningPermitted).toBe(false);
    expect(joined.session.storeAudioRecordings).toBe(false);

    // 2. Attempting capture before explicit permission MUST fail (no secret recording!)
    await expect(
      manager.processSpokenTurn({
        guildId: 'guild-v1',
        userId: 'user-1',
        pcm48kStereo: Buffer.alloc(16000),
      })
    ).rejects.toThrow(/Listening is not permitted/);

    // 3. Permit listening -> full STT -> Central AI (Somali) -> TTS -> Playback succeeds
    manager.setListening('guild-v1', true);
    const turn = await manager.processSpokenTurn({
      guildId: 'guild-v1',
      userId: 'user-1',
      pcm48kStereo: Buffer.alloc(48000),
    });
    expect(turn).not.toBeNull();
    expect(turn?.detectedLanguage).toBe('so');
    expect(turn?.reply).toContain('Waan ku maqlay');
    expect(turn?.storedRecording).toBe(false);
    expect(playedBytes).toBeGreaterThan(0);

    // 4. Mute immediately blocks listening again
    manager.setMuted('guild-v1', true);
    expect(manager.getSession('guild-v1')?.listeningPermitted).toBe(false);

    // 5. Stop speaking and Leave destroy resources cleanly
    expect(manager.stopSpeaking('guild-v1')).toBe(true);
    expect(stopCalled).toBe(1);
    expect(manager.leaveSession('guild-v1')).toBe(true);
    expect(destroyCalled).toBe(1);
    expect(manager.hasActiveSession('guild-v1')).toBe(false);
  });

  it('enforces CARDOSO MUSIC copyright & provider-terms validation, queue controls, and Voice AI coexistence', () => {
    // Rejects unauthorized scraping/ripping domains & HTTP/local SSRF
    expect(validateAuthorizedAudioSource('https://www.youtube.com/watch?v=abc').allowed).toBe(false);
    expect(validateAuthorizedAudioSource('https://open.spotify.com/track/123').allowed).toBe(false);
    expect(validateAuthorizedAudioSource('http://127.0.0.1/secret.mp3').allowed).toBe(false);

    // Accepts authorized HTTPS direct audio & public-domain streams
    expect(
      validateAuthorizedAudioSource('https://upload.wikimedia.org/wikipedia/commons/a/a9/Example.ogg')
        .allowed
    ).toBe(true);
    expect(validateAuthorizedAudioSource('https://ice1.somafm.com/groovesalad-128-mp3').allowed).toBe(
      true
    );

    let voiceAiBusy = true;
    const music = new MusicQueueManager({
      isVoiceAiBusy: () => voiceAiBusy,
    });

    // Coexistence guard prevents conflict while Voice AI is active
    expect(() =>
      music.enqueue({
        guildId: 'guild-m1',
        url: 'https://upload.wikimedia.org/wikipedia/commons/a/a9/Example.ogg',
        title: 'Ambient Track',
        requestedBy: 'dj-1',
      })
    ).toThrow(/CARDOSO VOICE AI is currently active/);

    // Once Voice AI leaves, full queue controls work cleanly
    voiceAiBusy = false;
    const first = music.enqueue({
      guildId: 'guild-m1',
      url: 'https://upload.wikimedia.org/wikipedia/commons/a/a9/Example.ogg',
      title: 'Track One',
      requestedBy: 'dj-1',
    });
    expect(first.startedImmediately).toBe(true);
    expect(first.state.playbackOnly).toBe(true);

    const second = music.enqueue({
      guildId: 'guild-m1',
      url: 'https://ice1.somafm.com/groovesalad-128-mp3',
      title: 'Track Two',
      requestedBy: 'dj-1',
    });
    expect(second.startedImmediately).toBe(false);
    expect(second.state.queue).toHaveLength(1);

    expect(music.pause('guild-m1').status).toBe('paused');
    expect(music.resume('guild-m1').status).toBe('playing');

    const skipped = music.skip('guild-m1');
    expect(skipped.skipped?.title).toBe('Track One');
    expect(skipped.next?.title).toBe('Track Two');

    expect(music.stop('guild-m1').status).toBe('idle');
  });

  it('supports CARDOSO MUSIC v2 presets, Audius streams, loop modes, auto-advance, and volume bounds', async () => {
    // 1. Instant presets resolve without needing external network calls
    const quran = await resolveMusicInput('quran');
    expect(quran.result.url).toBe(RADIO_PRESETS.quran.url);
    expect(quran.result.isLiveStream).toBe(true);
    expect(formatDuration(undefined, true)).toBe('LIVE');
    expect(formatDuration(185, false)).toBe('3:05');

    // 2. Official Audius stream URLs are authorized while YouTube remains strictly blocked
    expect(
      validateAuthorizedAudioSource('https://api.audius.co/v1/tracks/95wro/stream?app_name=cardoso_bots')
        .allowed
    ).toBe(true);
    await expect(resolveMusicInput('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).rejects.toThrow(
      /copyright/i
    );

    // 3. Loop modes (track & queue) + volume clamping
    const music = new MusicQueueManager();
    music.enqueue({
      guildId: 'g-v2',
      url: 'https://api.audius.co/v1/tracks/95wro/stream?app_name=cardoso_bots',
      title: 'Lofi Sky',
      artist: 'Lofi Beats',
      source: 'audius',
      durationSeconds: 71,
      requestedBy: 'tester',
    });
    music.enqueue({
      guildId: 'g-v2',
      url: RADIO_PRESETS.chill.url,
      title: 'Chill Stream',
      source: 'radio',
      isLiveStream: true,
      requestedBy: 'tester',
    });

    expect(music.setVolume('g-v2', 200).volume).toBe(150);
    expect(music.setVolume('g-v2', 2).volume).toBe(10);

    // Track loop repeats current track
    music.setLoopMode('g-v2', 'track');
    expect(music.advanceTrack('g-v2').next?.title).toBe('Lofi Sky');

    // Queue loop rotates finished track to the back
    music.setLoopMode('g-v2', 'queue');
    const rot1 = music.advanceTrack('g-v2');
    expect(rot1.next?.title).toBe('Chill Stream');
    expect(rot1.state.queue[0]?.title).toBe('Lofi Sky');

    expect(music.cycleLoopMode('g-v2').loopMode).toBe('off');
  });

  it('supports CARDOSO QURAN 114 Surahs, 8 famous Sheikhs, and authorized Cloudflare audio URLs', () => {
    expect(QURAN_SURAHS).toHaveLength(114);
    expect(Object.keys(QURAN_RECITERS)).toHaveLength(8);
    expect(findQuranSurah('36')?.name).toBe('Ya-Sin');
    expect(findQuranSurah('yasin')?.number).toBe(36);
    expect(findQuranSurah('Al-Baqarah')?.number).toBe(2);
    expect(findQuranSurah('kahf')?.number).toBe(18);
    const url = buildSurahAudioUrl('alafasy', 36);
    expect(url).toBe('https://download.quranicaudio.com/quran/mishaari_raashid_al_3afaasee/036.mp3');
    expect(validateAuthorizedAudioSource(url).allowed).toBe(true);
  });
});
