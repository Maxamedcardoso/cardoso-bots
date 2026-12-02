import { CheckCircle2, Lock, Mic, Music, Terminal } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { VoiceSystemStatusResponse } from '@cardoso/shared';
import { fetchVoiceSystemStatus } from '../lib/api';

export function VoiceStatusCard() {
  const [status, setStatus] = useState<VoiceSystemStatusResponse | null>(null);

  useEffect(() => {
    let active = true;
    fetchVoiceSystemStatus().then((data) => {
      if (active) setStatus(data);
    });
    return () => {
      active = false;
    };
  }, []);

  return (
    <section className="glass-panel mt-8 p-6 sm:p-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-violet-300">
            <Mic className="h-5 w-5" />
            <span className="font-mono text-xs font-semibold uppercase tracking-wider">
              Phase 5 Voice AI &amp; Authorized Music Diagnostics
            </span>
          </div>
          <h2 className="mt-1 font-display text-2xl font-bold text-white">
            Consent-First Voice Pipeline (Single-Speaker MVP)
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            Discord Voice → Transient PCM/WAV → Whisper.cpp STT → Central AI Engine → Piper TTS →
            Playback. Runs cleanly alongside copyright-compliant CARDOSO MUSIC.
          </p>
        </div>

        <div className="flex flex-wrap gap-2 text-[11px]">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/35 bg-emerald-500/10 px-3 py-1 font-semibold text-emerald-300">
            <Lock className="h-3.5 w-3.5" />
            Zero Secret Recording
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-400/35 bg-cyan-500/10 px-3 py-1 font-semibold text-cyan-200">
            <Music className="h-3.5 w-3.5" />
            Copyright Guard Active
          </span>
        </div>
      </div>

      {status && (
        <div className="mt-5 grid gap-3 md:grid-cols-3">
          {status.binaries.map((bin) => (
            <div
              key={bin.name}
              className="rounded-xl border border-slate-800 bg-obsidian-950/85 p-4 text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-mono font-semibold text-white">
                  <Terminal className="h-3.5 w-3.5 text-violet-400" />
                  {bin.name}
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold ${
                    bin.available
                      ? 'bg-emerald-500/15 text-emerald-300'
                      : 'bg-amber-500/15 text-amber-200'
                  }`}
                >
                  {bin.available ? 'READY' : 'SETUP NEEDED'}
                </span>
              </div>
              <p className="mt-1 truncate font-mono text-[11px] text-slate-400">
                {bin.configuredPath}
              </p>
              <p className="mt-2 text-[11px] leading-relaxed text-slate-400">{bin.installHint}</p>
            </div>
          ))}
        </div>
      )}

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-obsidian-950/75 p-4 text-xs text-slate-300">
        <span className="inline-flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          Discord commands ready: <code className="font-mono text-cyan-300">/voice join|listen|mute|stop|ask|leave</code> &amp;{' '}
          <code className="font-mono text-cyan-300">/music play|queue|pause|resume|skip|stop</code>
        </span>
        <span className="font-mono text-[11px] text-violet-300">
          Worker: npm run dev:voice
        </span>
      </div>
    </section>
  );
}
