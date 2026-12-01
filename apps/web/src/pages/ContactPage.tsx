import { AlertCircle, CheckCircle2, ChevronDown, Mail, Send, Shield } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import type { SupportInquiryInput, SupportInquiryReceipt } from '@cardoso/shared';
import { useLanguage } from '../i18n/LanguageContext';
import { submitSupportInquiry } from '../lib/api';

const FAQS = [
  {
    q: 'Can I run CARDOSO BOTS locally on an 8GB RAM Windows laptop without paid APIs?',
    a: 'Yes. Phase 1 runs smoothly with Node.js on under 300 MB RAM. Later AI and Voice modules prioritize free-tier online providers plus local Ollama / Whisper.cpp / Piper as separate startable services so you never overload 8GB RAM.',
  },
  {
    q: 'Does CARDOSO BOTS promise unlimited free AI or unlimited 24/7 free cloud hosting?',
    a: 'No. We are transparent: free-tier online AI providers enforce rate/token caps, local Ollama depends on your hardware, and 24/7 global production uptime eventually requires your own VPS or paid hosting once you deploy publicly.',
  },
  {
    q: 'How good is Somali and Arabic language support?',
    a: 'Somali (Soomaali), English, and Arabic are first-class citizens across the UI, CARDOSO AI, and CARDOSO TRANSLATOR. Phase 4 includes dedicated Somali conversational quality benchmarks before release.',
  },
  {
    q: 'How do I activate Discord OAuth2 sign-in locally?',
    a: 'Create a free Discord Application in the Discord Developer Portal, add http://127.0.0.1:4000/api/auth/discord/callback as a Redirect URI, paste DISCORD_CLIENT_ID and DISCORD_CLIENT_SECRET into your local .env file, and restart npm run dev. Email & password accounts work immediately out of the box.',
  },
];

export function ContactPage() {
  const { t } = useLanguage();
  const [form, setForm] = useState<SupportInquiryInput>({
    name: '',
    email: '',
    topic: 'general',
    serverSize: 'under-100',
    message: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<SupportInquiryReceipt | null>(null);
  const [openFaq, setOpenFaq] = useState<number>(0);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const result = await submitSupportInquiry(form);
      setReceipt(result);
      setForm({
        name: '',
        email: '',
        topic: 'general',
        serverSize: 'under-100',
        message: '',
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not reach the CARDOSO API. Make sure npm run dev is running.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
      <div className="max-w-3xl">
        <p className="text-xs font-semibold uppercase tracking-widest text-cyan-400">
          Real API-Backed Support
        </p>
        <h1 className="mt-2 font-display text-3xl font-bold text-white sm:text-5xl">
          {t.contact.title}
        </h1>
        <p className="mt-3 text-slate-300">{t.contact.subtitle}</p>
      </div>

      <div className="mt-10 grid gap-8 lg:grid-cols-12">
        {/* Real Support Form */}
        <div className="glass-panel p-6 sm:p-8 lg:col-span-7">
          <div className="flex items-center gap-2 text-cyan-300">
            <Mail className="h-5 w-5" />
            <h2 className="font-display text-xl font-bold text-white">Send a Support Inquiry</h2>
          </div>
          <p className="mt-1 text-xs text-slate-400">
            Connected live to <code className="font-mono text-cyan-300">POST /api/support/inquiries</code>{' '}
            with Zod validation, rate limiting, and local storage (migrates to PostgreSQL in Phase 3).
          </p>

          {receipt && (
            <div
              role="status"
              className="mt-5 rounded-xl border border-emerald-400/45 bg-emerald-500/10 p-4 text-sm text-emerald-100"
            >
              <div className="flex items-center gap-2 font-semibold text-emerald-300">
                <CheckCircle2 className="h-5 w-5" />
                <span>Inquiry Recorded Successfully</span>
              </div>
              <p className="mt-2 text-xs text-emerald-100/90">{receipt.message}</p>
              <p className="mt-2 font-mono text-xs text-emerald-200">
                Reference ID: <strong>{receipt.referenceId}</strong>
              </p>
              <p className="mt-1 font-mono text-[11px] text-emerald-300/80">
                Storage: {receipt.storageMode}
              </p>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="mt-5 flex items-start gap-2 rounded-xl border border-rose-400/45 bg-rose-500/10 p-4 text-sm text-rose-200"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="support-name" className="block text-xs font-semibold text-slate-300">
                  Full Name
                </label>
                <input
                  id="support-name"
                  type="text"
                  required
                  minLength={2}
                  maxLength={80}
                  value={form.name}
                  onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
                  placeholder="Mohamed Cardoso"
                  className="mt-1.5 w-full rounded-xl border border-slate-700/80 bg-obsidian-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none focus:ring-2 focus:ring-cyan-400/30"
                />
              </div>
              <div>
                <label htmlFor="support-email" className="block text-xs font-semibold text-slate-300">
                  Email Address
                </label>
                <input
                  id="support-email"
                  type="email"
                  required
                  value={form.email}
                  onChange={(e) => setForm((prev) => ({ ...prev, email: e.target.value }))}
                  placeholder="you@community.org"
                  className="mt-1.5 w-full rounded-xl border border-slate-700/80 bg-obsidian-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none focus:ring-2 focus:ring-cyan-400/30"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="support-topic" className="block text-xs font-semibold text-slate-300">
                  Topic
                </label>
                <select
                  id="support-topic"
                  value={form.topic}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      topic: e.target.value as SupportInquiryInput['topic'],
                    }))
                  }
                  className="mt-1.5 w-full rounded-xl border border-slate-700/80 bg-obsidian-950 px-3.5 py-2.5 text-sm text-white focus:border-cyan-400 focus:outline-none"
                >
                  <option value="general">General Question</option>
                  <option value="bot-setup">Bot Configuration & Setup</option>
                  <option value="self-hosting">Windows 8GB RAM Self-Hosting</option>
                  <option value="security">Security & Privacy Disclosure</option>
                  <option value="partnership">Community Partnership</option>
                </select>
              </div>
              <div>
                <label
                  htmlFor="support-server-size"
                  className="block text-xs font-semibold text-slate-300"
                >
                  Discord Server Size
                </label>
                <select
                  id="support-server-size"
                  value={form.serverSize}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      serverSize: e.target.value as SupportInquiryInput['serverSize'],
                    }))
                  }
                  className="mt-1.5 w-full rounded-xl border border-slate-700/80 bg-obsidian-950 px-3.5 py-2.5 text-sm text-white focus:border-cyan-400 focus:outline-none"
                >
                  <option value="under-100">Under 100 members</option>
                  <option value="100-1000">100 – 1,000 members</option>
                  <option value="1000-10000">1,000 – 10,000 members</option>
                  <option value="10000-plus">10,000+ members</option>
                  <option value="not-applicable">Developer / Self-Hoster</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="support-message" className="block text-xs font-semibold text-slate-300">
                Message (minimum 15 characters)
              </label>
              <textarea
                id="support-message"
                required
                minLength={15}
                maxLength={2000}
                rows={5}
                value={form.message}
                onChange={(e) => setForm((prev) => ({ ...prev, message: e.target.value }))}
                placeholder="Tell us about your Discord community, language needs, or technical question..."
                className="mt-1.5 w-full rounded-xl border border-slate-700/80 bg-obsidian-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none focus:ring-2 focus:ring-cyan-400/30"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="btn-primary w-full disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
            >
              <Send className="h-4 w-4" />
              <span>{submitting ? t.contact.submitting : t.contact.submit}</span>
            </button>
          </form>
        </div>

        {/* FAQ Accordion */}
        <div className="space-y-6 lg:col-span-5">
          <div className="glass-panel p-6">
            <h2 className="font-display text-xl font-bold text-white">Frequently Asked Questions</h2>
            <div className="mt-4 divide-y divide-slate-800">
              {FAQS.map((item, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div key={item.q} className="py-3.5">
                    <button
                      type="button"
                      onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                      aria-expanded={isOpen}
                      className="flex w-full items-center justify-between gap-3 text-left text-sm font-semibold text-slate-100 hover:text-cyan-200"
                    >
                      <span>{item.q}</span>
                      <ChevronDown
                        className={`h-4 w-4 shrink-0 text-cyan-400 transition-transform ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <p className="mt-2.5 text-xs leading-relaxed text-slate-400">{item.a}</p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="glass-panel border-cyan-400/30 p-6">
            <div className="flex items-center gap-2 text-cyan-300">
              <Shield className="h-5 w-5" />
              <h3 className="font-display text-base font-bold text-white">Security & Privacy Note</h3>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-400">
              Never share Discord Bot Tokens, OAuth Client Secrets, or AI API Keys in support
              messages. Keep all credentials strictly inside your local{' '}
              <code className="font-mono text-cyan-300">.env</code> file.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
