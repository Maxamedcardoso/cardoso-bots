import { Activity, Cpu } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLanguage } from '../i18n/LanguageContext';

export function Footer() {
  const { t } = useLanguage();
  const [apiOnline, setApiOnline] = useState<boolean | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/health')
      .then((res) => {
        if (active) setApiOnline(res.ok);
      })
      .catch(() => {
        if (active) setApiOnline(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <footer className="mt-20 border-t border-slate-800/80 bg-obsidian-950/90">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-10 md:grid-cols-4">
          <div className="md:col-span-2">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-400 to-indigo-600 text-obsidian-950">
                <Cpu className="h-5 w-5" />
              </div>
              <div>
                <p className="font-display text-base font-bold text-white">CARDOSO BOTS</p>
                <p className="text-xs text-cyan-300">{t.brandTagline}</p>
              </div>
            </div>
            <p className="mt-4 max-w-md text-sm leading-relaxed text-slate-400">
              {t.footer.description}
            </p>
            <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-slate-800 bg-obsidian-900 px-3 py-1.5 text-xs text-slate-300">
              <Activity
                className={`h-3.5 w-3.5 ${
                  apiOnline === true
                    ? 'text-emerald-400'
                    : apiOnline === false
                      ? 'text-amber-400'
                      : 'text-slate-500'
                }`}
              />
              <span>
                {apiOnline === true
                  ? 'API Connected · v1.0.0 Production Ready (All 8 Phases Live)'
                  : apiOnline === false
                    ? 'Catalog Mode (start API with npm run dev for live endpoints)'
                    : 'Checking API status...'}
              </span>
            </div>
          </div>

          <div>
            <h3 className="font-display text-sm font-semibold uppercase tracking-wider text-slate-200">
              Platform
            </h3>
            <ul className="mt-3 space-y-2 text-sm text-slate-400">
              <li>
                <Link to="/marketplace" className="transition hover:text-cyan-300">
                  Bot Marketplace (10 Bots)
                </Link>
              </li>
              <li>
                <Link to="/about" className="transition hover:text-cyan-300">
                  About & 8-Phase Roadmap
                </Link>
              </li>
              <li>
                <Link to="/login" className="transition hover:text-cyan-300">
                  Sign In & Discord OAuth2
                </Link>
              </li>
              <li>
                <Link to="/dashboard" className="transition hover:text-cyan-300">
                  Customer Dashboard
                </Link>
              </li>
              <li>
                <Link to="/account" className="transition hover:text-cyan-300">
                  Account & Connected Servers
                </Link>
              </li>
              <li>
                <Link to="/contact" className="transition hover:text-cyan-300">
                  Contact & Support
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="font-display text-sm font-semibold uppercase tracking-wider text-slate-200">
              Documentation
            </h3>
            <ul className="mt-3 space-y-2 text-sm text-slate-400">
              <li>
                <Link to="/docs#getting-started" className="transition hover:text-cyan-300">
                  Windows 8GB RAM Setup
                </Link>
              </li>
              <li>
                <Link to="/docs#free-first" className="transition hover:text-cyan-300">
                  Free-First AI & Limits
                </Link>
              </li>
              <li>
                <Link to="/docs#voice-privacy" className="transition hover:text-cyan-300">
                  Voice AI Consent Policy
                </Link>
              </li>
              <li>
                <Link to="/docs#security" className="transition hover:text-cyan-300">
                  Security & Tenant Isolation
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-start justify-between gap-3 border-t border-slate-800/80 pt-6 text-xs text-slate-500 sm:flex-row sm:items-center">
          <p>{t.footer.rights}</p>
          <p className="font-mono text-slate-400">v1.0.0 · Phase 8/8 Production Ready</p>
        </div>
      </div>
    </footer>
  );
}
