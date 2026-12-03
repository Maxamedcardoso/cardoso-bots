import { Cpu } from 'lucide-react';
import { Link } from 'react-router-dom';
import { DISCORD_BOT_INVITE_URL } from '../config/invite';
import { useLanguage } from '../i18n/LanguageContext';

export function Footer() {
  const { t } = useLanguage();

  return (
    <footer className="mt-16 border-t border-slate-800/80 bg-obsidian-950/90">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="flex flex-col items-start justify-between gap-8 md:flex-row md:items-center">
          <div>
            <Link to="/" className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-400 to-indigo-600 text-obsidian-950">
                <Cpu className="h-4 w-4" />
              </div>
              <span className="font-display text-base font-bold text-white">
                CARDOSO <span className="text-cyan-400">BOTS</span>
              </span>
            </Link>
            <p className="mt-2.5 max-w-md text-sm text-slate-400">{t.footer.description}</p>
          </div>

          <div className="flex flex-wrap items-center gap-6 text-sm font-medium text-slate-400">
            <Link to="/marketplace" className="transition hover:text-cyan-300">
              {t.nav.marketplace}
            </Link>
            <Link to="/dashboard" className="transition hover:text-cyan-300">
              {t.nav.dashboard}
            </Link>
            <Link to="/contact" className="transition hover:text-cyan-300">
              {t.nav.contact}
            </Link>
            <a
              href={DISCORD_BOT_INVITE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-cyan-300 transition hover:text-cyan-200"
            >
              {t.nav.addToDiscord}
            </a>
          </div>
        </div>

        <div className="mt-8 border-t border-slate-800/70 pt-6 text-xs text-slate-500">
          <p>{t.footer.rights}</p>
        </div>
      </div>
    </footer>
  );
}
