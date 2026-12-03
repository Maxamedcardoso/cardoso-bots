import {
  BookOpen,
  Check,
  Copy,
  Disc3,
  Music,
  Pause,
  Play,
  Radio,
  Save,
  Search,
  Volume2,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  fetchDashboardMediaCatalog,
  saveGuildMediaSettings,
  searchDashboardMusic,
  type DashboardMediaCatalog,
  type DashboardMusicSearchItem,
} from '../lib/api';

interface PreviewTrack {
  title: string;
  subtitle: string;
  url: string;
  discordCommand: string;
  kind: 'quran' | 'music';
}

interface MusicQuranStudioProps {
  guildId: string;
  guildName: string;
  initialMusic: {
    enabled: boolean;
    defaultVolume: number;
    defaultLoopMode: 'off' | 'track' | 'queue';
    defaultRadioStation: 'lofi' | 'chill' | 'pop' | 'jazz' | 'quran' | 'somali';
  };
  initialQuran: {
    enabled: boolean;
    defaultReciter: string;
    defaultRadioStation: string;
    defaultVolume: number;
    autoNextSurah: boolean;
  };
  onSaved?: () => void;
}

export function MusicQuranStudio({
  guildId,
  guildName,
  initialMusic,
  initialQuran,
  onSaved,
}: MusicQuranStudioProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [catalog, setCatalog] = useState<DashboardMediaCatalog | null>(null);

  // Settings state synced with Neon PostgreSQL
  const [musicEnabled, setMusicEnabled] = useState(initialMusic.enabled);
  const [musicVolume, setMusicVolume] = useState(initialMusic.defaultVolume);
  const [musicLoop, setMusicLoop] = useState(initialMusic.defaultLoopMode);
  const [musicRadio, setMusicRadio] = useState(initialMusic.defaultRadioStation);

  const [quranEnabled, setQuranEnabled] = useState(initialQuran.enabled);
  const [quranReciter, setQuranReciter] = useState(initialQuran.defaultReciter);
  const [quranRadio, setQuranRadio] = useState(initialQuran.defaultRadioStation);
  const [quranVolume, setQuranVolume] = useState(initialQuran.defaultVolume);
  const [quranAutoNext, setQuranAutoNext] = useState(initialQuran.autoNextSurah);

  // Live preview player state
  const [preview, setPreview] = useState<PreviewTrack | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [previewVolume, setPreviewVolume] = useState(0.75);
  const [copiedCmd, setCopiedCmd] = useState<string | null>(null);

  // Surah search & Music search
  const [surahFilter, setSurahFilter] = useState('');
  const [musicQuery, setMusicQuery] = useState('');
  const [musicResults, setMusicResults] = useState<DashboardMusicSearchItem[]>([]);
  const [searchingMusic, setSearchingMusic] = useState(false);

  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setMusicEnabled(initialMusic.enabled);
    setMusicVolume(initialMusic.defaultVolume);
    setMusicLoop(initialMusic.defaultLoopMode);
    setMusicRadio(initialMusic.defaultRadioStation);
  }, [initialMusic]);

  useEffect(() => {
    setQuranEnabled(initialQuran.enabled);
    setQuranReciter(initialQuran.defaultReciter);
    setQuranRadio(initialQuran.defaultRadioStation);
    setQuranVolume(initialQuran.defaultVolume);
    setQuranAutoNext(initialQuran.autoNextSurah);
  }, [initialQuran]);

  useEffect(() => {
    let active = true;
    fetchDashboardMediaCatalog()
      .then((data) => {
        if (active) setCatalog(data);
      })
      .catch(() => {
        // gracefully degrade if offline
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = previewVolume;
    }
  }, [previewVolume]);

  const activeReciterObj = useMemo(() => {
    return catalog?.reciters.find((r) => r.key === quranReciter) ?? catalog?.reciters[0] ?? null;
  }, [catalog, quranReciter]);

  const filteredSurahs = useMemo(() => {
    const all = catalog?.surahs ?? [];
    const q = surahFilter.trim().toLowerCase();
    if (!q) {
      // Show beloved Surahs by default
      const featuredNums = new Set([1, 2, 18, 19, 36, 55, 56, 67, 78, 112, 113, 114]);
      return all.filter((s) => featuredNums.has(s.number));
    }
    return all
      .filter(
        (s) =>
          String(s.number) === q ||
          s.name.toLowerCase().includes(q) ||
          s.arabicName.includes(surahFilter.trim())
      )
      .slice(0, 12);
  }, [catalog, surahFilter]);

  const playPreview = (track: PreviewTrack) => {
    setPreview(track);
    setIsPlaying(true);
    setTimeout(() => {
      if (audioRef.current) {
        audioRef.current.src = track.url;
        audioRef.current.volume = previewVolume;
        void audioRef.current.play().catch(() => setIsPlaying(false));
      }
    }, 30);
  };

  const togglePreviewPlay = () => {
    const el = audioRef.current;
    if (!el || !preview) return;
    if (el.paused) {
      void el.play().then(() => setIsPlaying(true)).catch(() => setIsPlaying(false));
    } else {
      el.pause();
      setIsPlaying(false);
    }
  };

  const copyCommand = async (cmd: string) => {
    try {
      await navigator.clipboard.writeText(cmd);
      setCopiedCmd(cmd);
      setTimeout(() => setCopiedCmd((prev) => (prev === cmd ? null : prev)), 2000);
    } catch {
      setStatusMsg(`Copy command: ${cmd}`);
    }
  };

  const handleMusicSearch = async (e: FormEvent) => {
    e.preventDefault();
    if (musicQuery.trim().length < 2) return;
    setSearchingMusic(true);
    setErrorMsg(null);
    try {
      const results = await searchDashboardMusic(musicQuery.trim());
      setMusicResults(results);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Search failed.');
    } finally {
      setSearchingMusic(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      await saveGuildMediaSettings(guildId, {
        music: {
          enabled: musicEnabled,
          defaultVolume: musicVolume,
          defaultLoopMode: musicLoop,
          defaultRadioStation: musicRadio,
        },
        quran: {
          enabled: quranEnabled,
          defaultReciter: quranReciter,
          defaultRadioStation: quranRadio,
          defaultVolume: quranVolume,
          autoNextSurah: quranAutoNext,
        },
      });
      setStatusMsg(`Music & Qur’an settings saved live for ${guildName}!`);
      onSaved?.();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mt-6 space-y-6">
      <audio
        ref={audioRef}
        onEnded={() => setIsPlaying(false)}
        onPause={() => setIsPlaying(false)}
        onPlay={() => setIsPlaying(true)}
      />

      {/* Sleek Top Studio Player Bar */}
      <div className="relative overflow-hidden rounded-2xl border border-cyan-400/30 bg-gradient-to-r from-emerald-950/70 via-obsidian-900 to-fuchsia-950/60 p-6 shadow-glow">
        <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
          <div className="flex items-center gap-4">
            <div
              className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border ${
                preview?.kind === 'quran'
                  ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-300'
                  : 'border-fuchsia-400/50 bg-fuchsia-500/20 text-fuchsia-300'
              }`}
            >
              <Disc3 className={`h-7 w-7 ${isPlaying ? 'animate-spin' : ''}`} />
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-widest text-cyan-300">
                CARDOSO Live Audio Studio · {guildName}
              </p>
              <h3 className="mt-0.5 font-display text-xl font-bold text-white">
                {preview ? preview.title : 'Pick any Surah, Sheikh, Radio, or Song to Preview'}
              </h3>
              <p className="text-xs text-slate-300">
                {preview
                  ? preview.subtitle
                  : 'Listen right here in your browser or copy the 1-click Discord voice command.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {preview && (
              <>
                <button
                  type="button"
                  onClick={togglePreviewPlay}
                  className="inline-flex items-center gap-2 rounded-xl bg-cyan-400 px-4 py-2 text-xs font-bold text-obsidian-950 transition hover:brightness-110"
                >
                  {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                  <span>{isPlaying ? 'Pause' : 'Play'}</span>
                </button>
                <div className="flex items-center gap-2 rounded-xl border border-slate-700/80 bg-obsidian-950/70 px-3 py-2">
                  <Volume2 className="h-4 w-4 text-cyan-300" />
                  <input
                    type="range"
                    min={0.1}
                    max={1}
                    step={0.05}
                    value={previewVolume}
                    onChange={(e) => setPreviewVolume(Number(e.target.value))}
                    aria-label="Preview volume"
                    className="w-20 accent-cyan-400"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => void copyCommand(preview.discordCommand)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-3.5 py-2 font-mono text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/25"
                >
                  {copiedCmd === preview.discordCommand ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {copiedCmd === preview.discordCommand ? 'Copied!' : 'Copy Discord Cmd'}
                  </span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => void handleSave()}
              disabled={saving}
              className="btn-primary py-2.5 text-xs"
            >
              <Save className="h-4 w-4" />
              <span>{saving ? 'Saving...' : 'Save Studio Settings'}</span>
            </button>
          </div>
        </div>

        {statusMsg && (
          <div className="mt-4 rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-4 py-2.5 text-xs font-semibold text-emerald-200">
            ✅ {statusMsg}
          </div>
        )}
        {errorMsg && (
          <div className="mt-4 rounded-xl border border-rose-400/40 bg-rose-500/15 px-4 py-2.5 text-xs font-semibold text-rose-200">
            ⚠️ {errorMsg}
          </div>
        )}
      </div>

      {/* Main 2-Column Modern Studio: CARDOSO QURAN + CARDOSO MUSIC */}
      <div className="grid gap-6 xl:grid-cols-2">
        {/* LEFT: CARDOSO QURAN STUDIO */}
        <section className="glass-panel relative overflow-hidden border-emerald-400/25 p-6">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-emerald-400 via-teal-400 to-amber-400" />
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-emerald-400/35 bg-emerald-500/15 text-emerald-300">
                <BookOpen className="h-5 w-5" />
              </div>
              <div>
                <h4 className="font-display text-lg font-bold text-white">CARDOSO QURAN</h4>
                <p className="text-xs text-slate-400">
                  114 Surahs · 8 Famous Sheikhs · Somali/Arabic/English Ayah
                </p>
              </div>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={quranEnabled}
              onClick={() => setQuranEnabled((v) => !v)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                quranEnabled
                  ? 'bg-emerald-400 text-obsidian-950'
                  : 'border border-slate-700 bg-obsidian-950 text-slate-400'
              }`}
            >
              {quranEnabled ? 'ENABLED' : 'DISABLED'}
            </button>
          </div>

          {/* Quran Server Defaults */}
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Default Sheikh Reciter
              </label>
              <select
                value={quranReciter}
                onChange={(e) => setQuranReciter(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-700/80 bg-obsidian-950 px-3 py-2 text-xs text-white focus:border-emerald-400 focus:outline-none"
              >
                {(catalog?.reciters ?? [
                  { key: 'alafasy', name: 'Sheikh Mishary Rashid Alafasy', arabicName: '' },
                ]).map((r) => (
                  <option key={r.key} value={r.key}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Default Volume ({quranVolume}%)
              </label>
              <input
                type="range"
                min={10}
                max={150}
                value={quranVolume}
                onChange={(e) => setQuranVolume(Number(e.target.value))}
                className="mt-3 w-full accent-emerald-400"
              />
            </div>
          </div>

          <label className="mt-3 flex items-center gap-2.5 text-xs text-slate-300">
            <input
              type="checkbox"
              checked={quranAutoNext}
              onChange={(e) => setQuranAutoNext(e.target.checked)}
              className="h-4 w-4 rounded accent-emerald-400"
            />
            <span>Auto-queue next Surah so recitation continues seamlessly</span>
          </label>

          {/* 24/7 Live Quran Radio Pills */}
          <div className="mt-5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
              24/7 Live Qur’an Radio Stations
            </p>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {(catalog?.quranRadios ?? []).map((st) => {
                const cmd = `/quran radio station:${st.key}`;
                return (
                  <div
                    key={st.key}
                    className={`flex items-center justify-between gap-2 rounded-xl border p-2.5 text-xs transition ${
                      quranRadio === st.key
                        ? 'border-emerald-400/50 bg-emerald-500/10'
                        : 'border-slate-800 bg-obsidian-950/70'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setQuranRadio(st.key);
                        playPreview({
                          title: st.title,
                          subtitle: st.reciter,
                          url: st.url,
                          discordCommand: cmd,
                          kind: 'quran',
                        });
                      }}
                      className="flex min-w-0 items-center gap-2 text-left text-slate-100 hover:text-emerald-300"
                    >
                      <Radio className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                      <span className="truncate font-medium">{st.reciter}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void copyCommand(cmd)}
                      title={`Copy ${cmd}`}
                      className="rounded-lg border border-slate-700 px-2 py-1 font-mono text-[10px] text-slate-300 hover:border-emerald-400/50 hover:text-emerald-200"
                    >
                      {copiedCmd === cmd ? '✓' : 'Copy'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Searchable 114 Surah Browser */}
          <div className="mt-5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-300">
                Browse 114 Surahs ({activeReciterObj?.name ?? 'Alafasy'})
              </p>
              <input
                type="search"
                value={surahFilter}
                onChange={(e) => setSurahFilter(e.target.value)}
                placeholder="Search Surah (36, Ya-Sin, Kahf)..."
                className="w-48 rounded-lg border border-slate-700/80 bg-obsidian-950 px-2.5 py-1 text-xs text-white placeholder-slate-500 focus:border-emerald-400 focus:outline-none"
              />
            </div>

            <div className="mt-2.5 grid max-h-60 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
              {filteredSurahs.map((surah) => {
                const padded = String(surah.number).padStart(3, '0');
                const audioUrl = activeReciterObj
                  ? `${activeReciterObj.basePath}/${padded}.mp3`
                  : `https://download.quranicaudio.com/quran/mishaari_raashid_al_3afaasee/${padded}.mp3`;
                const cmd = `/quran play surah:${surah.number} reciter:${quranReciter}`;

                return (
                  <div
                    key={surah.number}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-800/90 bg-obsidian-950/80 px-3 py-2 text-xs hover:border-emerald-400/40"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        playPreview({
                          title: `Surah ${surah.number}. ${surah.name} (${surah.arabicName})`,
                          subtitle: `${activeReciterObj?.name ?? 'Mishary Alafasy'} · ${surah.ayahs} Ayahs`,
                          url: audioUrl,
                          discordCommand: cmd,
                          kind: 'quran',
                        })
                      }
                      className="flex min-w-0 items-center gap-2 text-left"
                    >
                      <Play className="h-3 w-3 shrink-0 text-emerald-400" />
                      <span className="truncate font-semibold text-slate-100">
                        {surah.number}. {surah.name}
                      </span>
                      <span className="text-[11px] text-amber-300/90">{surah.arabicName}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void copyCommand(cmd)}
                      className="shrink-0 rounded-md border border-slate-700 px-1.5 py-0.5 font-mono text-[10px] text-slate-300 hover:border-emerald-400/50"
                    >
                      {copiedCmd === cmd ? '✓' : '/quran'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* RIGHT: CARDOSO MUSIC STUDIO */}
        <section className="glass-panel relative overflow-hidden border-fuchsia-400/25 p-6">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-fuchsia-500 via-violet-500 to-cyan-400" />
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-fuchsia-400/35 bg-fuchsia-500/15 text-fuchsia-300">
                <Music className="h-5 w-5" />
              </div>
              <div>
                <h4 className="font-display text-lg font-bold text-white">CARDOSO MUSIC v2</h4>
                <p className="text-xs text-slate-400">
                  Audius Songs · 40,000+ Live Radio Streams · Direct HTTPS Audio
                </p>
              </div>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={musicEnabled}
              onClick={() => setMusicEnabled((v) => !v)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                musicEnabled
                  ? 'bg-fuchsia-400 text-obsidian-950'
                  : 'border border-slate-700 bg-obsidian-950 text-slate-400'
              }`}
            >
              {musicEnabled ? 'ENABLED' : 'DISABLED'}
            </button>
          </div>

          {/* Music Server Defaults */}
          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Volume ({musicVolume}%)
              </label>
              <input
                type="range"
                min={10}
                max={150}
                value={musicVolume}
                onChange={(e) => setMusicVolume(Number(e.target.value))}
                className="mt-3 w-full accent-fuchsia-400"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Default Loop
              </label>
              <select
                value={musicLoop}
                onChange={(e) => setMusicLoop(e.target.value as 'off' | 'track' | 'queue')}
                className="mt-1.5 w-full rounded-xl border border-slate-700/80 bg-obsidian-950 px-3 py-2 text-xs text-white focus:border-fuchsia-400 focus:outline-none"
              >
                <option value="off">Off</option>
                <option value="track">Repeat Track</option>
                <option value="queue">Repeat Queue</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Favorite Radio
              </label>
              <select
                value={musicRadio}
                onChange={(e) =>
                  setMusicRadio(
                    e.target.value as 'lofi' | 'chill' | 'pop' | 'jazz' | 'quran' | 'somali'
                  )
                }
                className="mt-1.5 w-full rounded-xl border border-slate-700/80 bg-obsidian-950 px-3 py-2 text-xs text-white focus:border-fuchsia-400 focus:outline-none"
              >
                <option value="lofi">Lo-Fi Beats</option>
                <option value="chill">SomaFM Chill</option>
                <option value="pop">Radio Paradise HD</option>
                <option value="jazz">Nu-Jazz</option>
                <option value="quran">Quran Radio</option>
                <option value="somali">Somali Audio</option>
              </select>
            </div>
          </div>

          {/* Instant Live Radio Cards */}
          <div className="mt-5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-fuchsia-300">
              One-Click 24/7 Live Radio Presets
            </p>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {(catalog?.musicRadios ?? []).map((st) => {
                const cmd = `/music radio station:${st.key}`;
                return (
                  <div
                    key={st.key}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-obsidian-950/75 p-2.5 text-xs hover:border-fuchsia-400/45"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        playPreview({
                          title: st.title,
                          subtitle: st.artist,
                          url: st.url,
                          discordCommand: cmd,
                          kind: 'music',
                        })
                      }
                      className="flex min-w-0 items-center gap-2 text-left text-slate-100 hover:text-fuchsia-300"
                    >
                      <Play className="h-3 w-3 shrink-0 text-fuchsia-400" />
                      <span className="truncate font-medium">{st.title}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void copyCommand(cmd)}
                      className="shrink-0 rounded-lg border border-slate-700 px-2 py-1 font-mono text-[10px] text-slate-300 hover:border-fuchsia-400/50"
                    >
                      {copiedCmd === cmd ? '✓' : 'Copy'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Live Song & Station Search */}
          <div className="mt-5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-cyan-300">
              Live Song & Station Explorer (Preview + Copy Discord Command)
            </p>
            <form onSubmit={(e) => void handleMusicSearch(e)} className="mt-2 flex gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={musicQuery}
                  onChange={(e) => setMusicQuery(e.target.value)}
                  placeholder="Search song, artist, lofi, chill, somali..."
                  className="w-full rounded-xl border border-slate-700/80 bg-obsidian-950 py-2 pl-9 pr-3 text-xs text-white placeholder-slate-500 focus:border-fuchsia-400 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={searchingMusic}
                className="rounded-xl bg-gradient-to-r from-fuchsia-500 to-cyan-400 px-4 py-2 text-xs font-bold text-obsidian-950 transition hover:brightness-110 disabled:opacity-60"
              >
                {searchingMusic ? 'Searching...' : 'Search'}
              </button>
            </form>

            {musicResults.length > 0 && (
              <div className="mt-3 space-y-2">
                {musicResults.map((track) => {
                  const cmd = `/music play query:${track.url}`;
                  return (
                    <div
                      key={track.url}
                      className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-obsidian-950/90 px-3 py-2 text-xs"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          playPreview({
                            title: track.title,
                            subtitle: `${track.artist} · ${track.source.toUpperCase()}`,
                            url: track.url,
                            discordCommand: cmd,
                            kind: 'music',
                          })
                        }
                        className="flex min-w-0 items-center gap-2.5 text-left"
                      >
                        <Play className="h-3.5 w-3.5 shrink-0 text-cyan-400" />
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-white">{track.title}</p>
                          <p className="truncate text-[11px] text-slate-400">
                            {track.artist} · {track.source}
                          </p>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => void copyCommand(cmd)}
                        className="shrink-0 rounded-lg border border-cyan-400/40 bg-cyan-400/10 px-2.5 py-1 font-mono text-[10px] font-semibold text-cyan-200 hover:bg-cyan-400/20"
                      >
                        {copiedCmd === cmd ? 'Copied!' : 'Copy /music'}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
