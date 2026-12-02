import { AlertCircle, Cpu, Send, Sparkles } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import type {
  AiChatTestResponse,
  AiEngineStatusResponse,
  AiPersonalityId,
} from '@cardoso/shared';
import { fetchAiEngineStatus, sendAiChatTest } from '../lib/api';

export function AiEnginePlayground() {
  const [status, setStatus] = useState<AiEngineStatusResponse | null>(null);
  const [prompt, setPrompt] = useState('');
  const [personality, setPersonality] = useState<AiPersonalityId>('helpful-global');
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<AiChatTestResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetchAiEngineStatus().then((data) => {
      if (active) setStatus(data);
    });
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!prompt.trim()) return;
    setRunning(true);
    setError(null);
    setResult(null);

    try {
      const response = await sendAiChatTest({ prompt: prompt.trim(), personality });
      setResult(response);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach Central AI Engine.');
    } finally {
      setRunning(false);
    }
  };

  return (
    <section className="glass-panel mt-8 p-6 sm:p-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-cyan-300">
            <Sparkles className="h-5 w-5" />
            <span className="font-mono text-xs font-semibold uppercase tracking-wider">
              Phase 4 Free-First Central AI Engine
            </span>
          </div>
          <h2 className="mt-1 font-display text-2xl font-bold text-white">
            Live Multilingual AI Engine Test (Somali · English · Arabic)
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            {status?.freeFirstNotice ??
              'Tries 1 official free-tier online provider (Gemini -> optional Groq), then automatically falls back to Local Ollama. Never silently switches to paid billing.'}
          </p>
        </div>
      </div>

      {/* Live Provider Health Pills */}
      {status && (
        <div className="mt-5 grid gap-3 md:grid-cols-3">
          {status.providers.map((provider) => (
            <div
              key={provider.name}
              className="rounded-xl border border-slate-800 bg-obsidian-950/85 p-3.5 text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-mono font-semibold text-white">
                  <Cpu className="h-3.5 w-3.5 text-cyan-400" />
                  {provider.name}
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold ${
                    provider.configured && provider.reachable
                      ? 'bg-emerald-500/15 text-emerald-300'
                      : provider.configured
                        ? 'bg-amber-500/15 text-amber-200'
                        : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  {provider.configured && provider.reachable
                    ? 'READY'
                    : provider.configured
                      ? 'OFFLINE'
                      : 'NOT SET'}
                </span>
              </div>
              <p className="mt-1 font-mono text-[11px] text-cyan-300">{provider.model}</p>
              <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">{provider.note}</p>
            </div>
          ))}
        </div>
      )}

      {/* Test Prompt Form */}
      <form onSubmit={handleSubmit} className="mt-6 space-y-4">
        <div className="grid gap-3 sm:grid-cols-12">
          <div className="sm:col-span-9">
            <label htmlFor="ai-test-prompt" className="block text-xs font-semibold text-slate-300">
              Test Prompt (try Somali: &ldquo;Asc walaal sidee tahay?&rdquo;, English, or Arabic)
            </label>
            <input
              id="ai-test-prompt"
              type="text"
              required
              maxLength={2000}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Asc walaal, ii sharax faa'iidada CARDOSO BOTS..."
              className="mt-1.5 w-full rounded-xl border border-slate-700/80 bg-obsidian-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none focus:ring-2 focus:ring-cyan-400/30"
            />
          </div>
          <div className="sm:col-span-3">
            <label
              htmlFor="ai-test-personality"
              className="block text-xs font-semibold text-slate-300"
            >
              Personality
            </label>
            <select
              id="ai-test-personality"
              value={personality}
              onChange={(e) => setPersonality(e.target.value as AiPersonalityId)}
              className="mt-1.5 w-full rounded-xl border border-slate-700/80 bg-obsidian-950 px-3 py-2.5 text-sm text-white focus:border-cyan-400 focus:outline-none"
            >
              <option value="helpful-global">Helpful Global</option>
              <option value="community">Community Host</option>
              <option value="formal">Formal</option>
              <option value="coder">Developer Mentor</option>
            </select>
          </div>
        </div>

        <button
          type="submit"
          disabled={running}
          className="btn-primary py-2.5 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <Send className="h-4 w-4" />
          <span>{running ? 'Generating via Central AI...' : 'Test Central AI Engine'}</span>
        </button>
      </form>

      {error && (
        <div
          role="alert"
          className="mt-5 flex items-start gap-2 rounded-xl border border-rose-400/45 bg-rose-500/10 p-4 text-xs text-rose-200"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
          <span>{error}</span>
        </div>
      )}

      {result && (
        <div
          role="status"
          className="mt-5 rounded-xl border border-cyan-400/40 bg-obsidian-950/90 p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5 font-mono text-[11px] text-cyan-300">
            <span>
              Provider: <strong>{result.providerName}</strong> ({result.model})
              {result.usedFallback ? ' · Automatic Fallback' : ''}
            </span>
            <span>
              Detected Lang: <strong>{result.detectedLanguage}</strong> · {result.latencyMs}ms
            </span>
          </div>
          <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-slate-100">
            {result.reply}
          </p>
        </div>
      )}
    </section>
  );
}
