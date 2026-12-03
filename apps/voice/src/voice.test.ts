import { CentralAiEngine, type AiProviderAdapter } from '@cardoso/ai';
import { createLogger } from '@cardoso/database';
import { describe, expect, it, vi } from 'vitest';
import {
  AudiusMusicProvider,
  buildSearchPlan,
  buildSurahAudioUrl,
  computePcm16Rms,
  deduplicateAndRankResults,
  DeezerMusicProvider,
  detectMusicQueryLanguage,
  expandSpokenText,
  findQuranSurah,
  formatDuration,
  InternetArchiveMusicProvider,
  isNoiseOrHallucinationTranscript,
  ItunesMusicProvider,
  JamendoMusicProvider,
  MusicPlaybackUnavailableError,
  MusicQueueManager,
  parseIso8601DurationSeconds,
  pcm48kStereoToWav16kMono,
  QURAN_RECITERS,
  QURAN_SURAHS,
  RADIO_PRESETS,
  RadioBrowserMusicProvider,
  resolveMusicInput,
  scoreTrackRelevance,
  searchAuthorizedLyrics,
  SoundCloudAuthorizedProvider,
  UniversalMusicSearchEngine,
  validateAuthorizedAudioSource,
  VoiceSessionManager,
  wavToPcm48kStereo,
  YouTubeDataApiProvider,
  type MusicProviderAdapter,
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

  it('supports Universal Music Engine smart multilingual search, Somali transliterations, typo matching, and strict relevance filtering', () => {
    // 1. Language detection & Somali Unicode preservation
    expect(detectMusicQueryLanguage('Xasan Aadan Samatar')).toBe('so');
    expect(detectMusicQueryLanguage('Nimco Dareen')).toBe('so');
    expect(detectMusicQueryLanguage('أغاني عربية رومانسية')).toBe('ar');
    expect(detectMusicQueryLanguage('Türkçe müzik')).toBe('tr');
    expect(detectMusicQueryLanguage('Hindi bollywood songs')).toBe('hi');
    expect(detectMusicQueryLanguage('Shape of You')).toBe('en');

    // 2. Transliteration variants keep original first and add Hassan/Adan/Aden equivalents
    const samatarPlan = buildSearchPlan('Xasan Aadan Samatar');
    expect(samatarPlan.variants[0]).toBe('Xasan Aadan Samatar');
    expect(samatarPlan.variants.some((v) => /hassan/i.test(v) && /samatar/i.test(v))).toBe(true);
    expect(samatarPlan.intent).toBe('specific_track');

    // 3. Broad genre/mood intent expands Somali old songs without breaking specific tracks
    const oldSomaliPlan = buildSearchPlan('Somali old songs');
    expect(oldSomaliPlan.intent).toBe('genre_mood');
    expect(oldSomaliPlan.expandedQueries.some((q) => /qaraami/i.test(q))).toBe(true);

    // 4. Typo tolerance + never replacing requested song with unrelated track
    const nimcoPlan = buildSearchPlan('Nimko Daren');
    const ranked = deduplicateAndRankResults(nimcoPlan, [
      {
        title: 'Unrelated Anime OST',
        artist: 'Random Composer',
        url: 'https://archive.org/download/anime/test.mp3',
        source: 'archive',
        availability: 'full',
      },
      {
        title: 'Macaanow',
        artist: 'Nimco Dareen',
        url: 'https://audio-ssl.itunes.apple.com/preview/macaanow.m4a',
        source: 'itunes',
        availability: 'preview',
      },
      {
        title: 'Macaanow',
        artist: 'Nimco Dareen',
        url: 'https://cdnt-preview.dzcdn.net/macaanow.mp3',
        source: 'deezer',
        availability: 'preview',
      },
    ]);
    // Unrelated Anime OST is filtered out; duplicate Nimco Dareen tracks are deduplicated to 1
    expect(ranked).toHaveLength(1);
    expect(ranked[0]?.artist).toBe('Nimco Dareen');
    expect(scoreTrackRelevance(samatarPlan, {
      title: 'Hanaan',
      artist: 'Hassan Aden Samatar',
      url: 'https://audio-ssl.itunes.apple.com/hanaan.m4a',
      source: 'itunes',
      availability: 'preview',
    })).toBeGreaterThanOrEqual(70);
  });

  it('tests YouTube, SoundCloud, iTunes, Deezer, Jamendo, Audius, Archive, RadioBrowser, and Lyrics adapters cleanly', async () => {
    expect(parseIso8601DurationSeconds('PT4M13S')).toBe(253);

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();

      if (url.includes('googleapis.com/youtube/v3/search')) {
        return new Response(
          JSON.stringify({
            items: [
              {
                id: { videoId: 'yt_somali_1' },
                snippet: {
                  title: 'Nimco Dareen - Macaanow (Official Video)',
                  channelTitle: 'Nimco Dareen Official',
                  thumbnails: { high: { url: 'https://i.ytimg.com/vi/yt_somali_1/hqdefault.jpg' } },
                },
              },
            ],
          }),
          { status: 200 }
        );
      }
      if (url.includes('googleapis.com/youtube/v3/videos')) {
        return new Response(
          JSON.stringify({
            items: [
              {
                id: 'yt_somali_1',
                contentDetails: { duration: 'PT3M26S' },
                snippet: {
                  title: 'Nimco Dareen - Macaanow',
                  channelTitle: 'Nimco Dareen Official',
                },
              },
            ],
          }),
          { status: 200 }
        );
      }
      if (url.includes('secure.soundcloud.com/oauth/token')) {
        return new Response(JSON.stringify({ access_token: 'sc_tok_test', expires_in: 3600 }), {
          status: 200,
        });
      }
      if (url.includes('api.soundcloud.com/tracks?')) {
        return new Response(
          JSON.stringify([
            {
              id: 777,
              title: 'Baydhabo',
              duration: 328000,
              permalink_url: 'https://soundcloud.com/samatar/baydhabo',
              streamable: true,
              access: 'playable',
              user: { username: 'Xasan Aadan Samatar' },
            },
          ]),
          { status: 200 }
        );
      }
      if (url.includes('api.soundcloud.com/tracks/777/streams')) {
        return new Response(
          JSON.stringify({ hls_aac_160_url: 'https://cf-hls-opus.sndcdn.com/playlist/777.m3u8' }),
          { status: 200 }
        );
      }
      if (url.includes('itunes.apple.com/search')) {
        return new Response(
          JSON.stringify({
            results: [
              {
                trackId: 101,
                trackName: 'Macaanow',
                artistName: 'Nimco Dareen',
                collectionName: 'Somali Hits',
                artworkUrl100: 'https://is1-ssl.mzstatic.com/image/100x100bb.jpg',
                trackTimeMillis: 206000,
                trackViewUrl: 'https://music.apple.com/track/101',
                previewUrl: 'https://audio-ssl.itunes.apple.com/macaanow.m4a',
              },
            ],
          }),
          { status: 200 }
        );
      }
      if (url.includes('api.deezer.com/search')) {
        return new Response(
          JSON.stringify({
            data: [
              {
                id: 202,
                title: 'Baydhabo',
                duration: 328,
                preview: 'https://cdnt-preview.dzcdn.net/baydhabo.mp3',
                link: 'https://www.deezer.com/track/202',
                artist: { name: 'Xasan Aadan Samatar' },
                album: { title: 'Classic', cover_medium: 'https://e-cdns-images.dzcdn.net/cover.jpg' },
              },
            ],
          }),
          { status: 200 }
        );
      }
      if (url.includes('api.jamendo.com/v3.0/tracks')) {
        return new Response(
          JSON.stringify({
            results: [
              {
                id: 'jam_1',
                name: 'Acoustic Horizon',
                duration: 190,
                artist_name: 'Jamendo Artist',
                audio: 'https://mp3d.jamendo.com/download/track/jam_1/mp32',
                shareurl: 'https://www.jamendo.com/track/jam_1',
              },
            ],
          }),
          { status: 200 }
        );
      }
      if (url === 'https://api.audius.co') {
        return new Response(JSON.stringify({ data: ['https://api.audius.co'] }), { status: 200 });
      }
      if (url.includes('v1/tracks/search')) {
        return new Response(
          JSON.stringify({
            data: [
              {
                id: 'aud_1',
                title: 'Shape of You Acoustic',
                duration: 210,
                is_streamable: true,
                is_available: true,
                permalink: '/artist/shape',
                stream: { url: 'https://node.audius.co/stream/aud_1.mp3' },
                user: { name: 'Acoustic Creator' },
              },
            ],
          }),
          { status: 200 }
        );
      }
      if (url.includes('node.audius.co/stream/aud_1.mp3')) {
        return new Response(new Uint8Array([0, 1, 2, 3]), {
          status: 206,
          headers: { 'Content-Type': 'audio/mpeg' },
        });
      }
      if (url.includes('archive.org/advancedsearch.php')) {
        return new Response(
          JSON.stringify({
            response: {
              docs: [{ identifier: 'somali-kaban-1', title: 'Somali Old Kaban', creator: 'Waaberi' }],
            },
          }),
          { status: 200 }
        );
      }
      if (url.includes('archive.org/metadata/somali-kaban-1/files')) {
        return new Response(
          JSON.stringify({ result: [{ name: 'kaban.mp3', length: '245' }] }),
          { status: 200 }
        );
      }
      if (url.includes('radio-browser.info/json/stations')) {
        return new Response(
          JSON.stringify([
            {
              stationuuid: 'rb_1',
              name: 'Mogadishu Somali Radio',
              country: 'Somalia',
              language: 'somali',
              url_resolved: 'https://ice1.somafm.com/groovesalad-128-mp3',
            },
          ]),
          { status: 200 }
        );
      }
      if (url.includes('lrclib.net/api/search')) {
        return new Response(
          JSON.stringify([
            {
              trackName: 'Shape of You',
              artistName: 'Ed Sheeran',
              plainLyrics: 'The club is not the best place to find a lover...',
            },
          ]),
          { status: 200 }
        );
      }
      return new Response('{}', { status: 404 });
    });

    try {
      const yt = new YouTubeDataApiProvider({ apiKey: 'test_yt_key' });
      const ytRes = await yt.search(buildSearchPlan('Nimco Dareen'));
      expect(ytRes[0]?.source).toBe('youtube');
      expect(ytRes[0]?.availability).toBe('metadata_only');
      expect(ytRes[0]?.url).toBe('');
      expect(ytRes[0]?.sourceUrl).toBe('https://www.youtube.com/watch?v=yt_somali_1');
      expect(ytRes[0]?.durationSeconds).toBe(206);

      const sc = new SoundCloudAuthorizedProvider({ clientId: 'cid', clientSecret: 'csec' });
      const scRes = await sc.search(buildSearchPlan('Xasan Aadan Samatar'));
      expect(scRes[0]?.source).toBe('soundcloud');
      expect(scRes[0]?.availability).toBe('full');
      expect(scRes[0]?.streamHeaders?.Authorization).toBe('OAuth sc_tok_test');

      const itRes = await new ItunesMusicProvider().search(buildSearchPlan('Nimco Dareen'));
      expect(itRes[0]?.availability).toBe('preview');
      expect(itRes[0]?.url).toContain('audio-ssl.itunes.apple.com');

      const dzRes = await new DeezerMusicProvider().search(buildSearchPlan('Xasan Aadan Samatar'));
      expect(dzRes[0]?.availability).toBe('preview');

      const jmRes = await new JamendoMusicProvider({ clientId: 'jm_test' }).search(
        buildSearchPlan('Acoustic Horizon')
      );
      expect(jmRes[0]?.availability).toBe('full');

      const auRes = await new AudiusMusicProvider().search(buildSearchPlan('Shape of You'));
      expect(auRes[0]?.availability).toBe('full');

      const arRes = await new InternetArchiveMusicProvider().search(buildSearchPlan('Somali old songs'));
      expect(arRes[0]?.source).toBe('archive');
      expect(arRes[0]?.url).toContain('archive.org/download/somali-kaban-1/kaban.mp3');

      const rbRes = await new RadioBrowserMusicProvider().search(buildSearchPlan('Somali radio'));
      expect(rbRes[0]?.isLiveStream).toBe(true);

      const lyr = await searchAuthorizedLyrics('Shape of You', {
        artist: 'Ed Sheeran',
        title: 'Shape of You',
      });
      expect(lyr?.sourceName).toBe('LRCLIB');
      expect(lyr?.lyrics).toContain('best place');

      // Metadata-only YouTube result throws MusicPlaybackUnavailableError cleanly with source link
      const metaOnlyEngine = new UniversalMusicSearchEngine([
        yt as MusicProviderAdapter,
      ]);
      const metaSearch = await metaOnlyEngine.search('Nimco Dareen');
      expect(metaSearch.playableMatch).toBeNull();
      expect(metaSearch.metadataOnlyMatch?.sourceUrl).toBe('https://www.youtube.com/watch?v=yt_somali_1');
      const err = new MusicPlaybackUnavailableError(metaSearch.metadataOnlyMatch!);
      expect(err.message).toContain('YouTube Terms of Service');
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it('supports queue remove, clear, shuffle, duplicate protection, rate limit, and 0-100 volume clamping', () => {
    const queue = new MusicQueueManager();
    const t1 = queue.enqueue({
      guildId: 'g-ops',
      url: 'https://upload.wikimedia.org/wikipedia/commons/a/a9/Example.ogg',
      title: 'First Track',
      artist: 'Artist A',
      requestedBy: 'user1',
    });
    expect(t1.startedImmediately).toBe(true);

    // Duplicate detection rejects re-adding identical active track
    expect(() =>
      queue.enqueue({
        guildId: 'g-ops',
        url: 'https://upload.wikimedia.org/wikipedia/commons/a/a9/Example.ogg',
        title: 'First Track',
        artist: 'Artist A',
        requestedBy: 'user1',
      })
    ).toThrow(/already playing or queued/);

    queue.enqueue({
      guildId: 'g-ops',
      url: 'https://ice1.somafm.com/groovesalad-128-mp3',
      title: 'Second Track',
      requestedBy: 'user1',
    });
    queue.enqueue({
      guildId: 'g-ops',
      url: 'https://ice2.somafm.com/sonicuniverse-128-mp3',
      title: 'Third Track',
      requestedBy: 'user1',
    });

    expect(queue.shuffleQueue('g-ops').count).toBe(2);
    const removed = queue.removeAt('g-ops', 1);
    expect(removed.state.queue).toHaveLength(1);

    expect(queue.clearUpcoming('g-ops').clearedCount).toBe(1);
    expect(queue.getState('g-ops').queue).toHaveLength(0);

    // 0-100 mute bounds supported when requested by !volume / /volume
    expect(queue.setVolume('g-ops', 0, { min: 0, max: 100 }).volume).toBe(0);
    expect(queue.setVolume('g-ops', 140, { min: 0, max: 100 }).volume).toBe(100);

    // Rollback clears unstarted track cleanly
    expect(queue.rollbackTrackIfCurrent('g-ops', t1.track.id).currentTrack).toBeNull();

    // Sliding-window rate limit allows normal traffic and throttles floods
    for (let i = 0; i < 3; i++) {
      expect(queue.checkRateLimit('g-ops', 'flooder', { maxRequests: 3, windowMs: 10_000 }).allowed).toBe(true);
    }
    expect(queue.checkRateLimit('g-ops', 'flooder', { maxRequests: 3, windowMs: 10_000 }).allowed).toBe(false);
  });
});
