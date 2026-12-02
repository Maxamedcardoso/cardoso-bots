import { Cpu, Globe, LayoutDashboard, LogIn, LogOut, Menu, ShieldCheck, User, X } from 'lucide-react';
import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { useLanguage } from '../i18n/LanguageContext';
import type { Locale } from '../i18n/translations';

const LOCALES: { code: Locale; label: string }[] = [
  { code: 'en', label: 'EN' },
  { code: 'so', label: 'SO' },
  { code: 'ar', label: 'AR' },
];

export function Navbar() {
  const navigate = useNavigate();
  const { locale, setLocale, t } = useLanguage();
  const { user, signOut } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems = [
    { to: '/', label: t.nav.home, end: true },
    { to: '/marketplace', label: t.nav.marketplace },
    { to: '/about', label: t.nav.about },
    { to: '/docs', label: t.nav.docs },
    { to: '/contact', label: t.nav.contact },
  ];

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `rounded-lg px-3 py-2 text-sm font-medium transition ${
      isActive
        ? 'bg-cyan-400/15 text-cyan-200 ring-1 ring-cyan-400/35'
        : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
    }`;

  const handleSignOut = async () => {
    setMobileOpen(false);
    await signOut();
    navigate('/login');
  };

  return (
    <header className="sticky top-0 z-50 border-b border-slate-800/80 bg-obsidian-950/85 backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6 lg:px-8">
        <Link to="/" className="flex items-center gap-3 focus:outline-none">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-400 via-sky-500 to-indigo-600 text-obsidian-950 shadow-glow">
            <Cpu className="h-5 w-5" />
          </div>
          <div className="leading-tight">
            <span className="block font-display text-lg font-bold tracking-wide text-white">
              CARDOSO <span className="text-cyan-400">BOTS</span>
            </span>
            <span className="hidden text-[11px] text-slate-400 sm:block">
              Global Discord AI Ecosystem
            </span>
          </div>
        </Link>

        <nav className="hidden items-center gap-1 md:flex" aria-label="Primary navigation">
          {navItems.map((item) => (
            <NavLink key={item.to} to={item.to} end={item.end} className={linkClass}>
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="hidden items-center gap-3 md:flex">
          <div
            className="flex items-center gap-1 rounded-xl border border-slate-700/70 bg-obsidian-900 p-1"
            role="group"
            aria-label="Language switcher"
          >
            <Globe className="mx-1.5 h-3.5 w-3.5 text-slate-400" />
            {LOCALES.map((item) => (
              <button
                key={item.code}
                type="button"
                onClick={() => setLocale(item.code)}
                className={`rounded-lg px-2 py-1 text-xs font-semibold transition ${
                  locale === item.code
                    ? 'bg-cyan-400 text-obsidian-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {user ? (
            <div className="flex items-center gap-2">
              {user.role === 'ADMIN' && (
                <Link
                  to="/admin"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/45 bg-amber-400/15 px-3 py-2 text-xs font-semibold text-amber-200 transition hover:bg-amber-400/25"
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span>{t.nav.admin}</span>
                </Link>
              )}
              <Link
                to="/dashboard"
                className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-400/40 bg-cyan-400/15 px-3 py-2 text-xs font-semibold text-cyan-200 transition hover:bg-cyan-400/25"
              >
                <LayoutDashboard className="h-3.5 w-3.5" />
                <span>{t.nav.dashboard}</span>
              </Link>
              <Link
                to="/account"
                className="inline-flex items-center gap-2 rounded-xl border border-emerald-400/40 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/20"
              >
                <User className="h-3.5 w-3.5" />
                <span className="max-w-[110px] truncate">{user.displayName}</span>
              </Link>
              <button
                type="button"
                onClick={handleSignOut}
                aria-label={t.nav.signOut}
                className="inline-flex items-center justify-center rounded-xl border border-slate-700/80 bg-obsidian-900 p-2 text-slate-300 transition hover:border-rose-400/50 hover:text-rose-200"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <Link
              to="/login"
              className="inline-flex items-center gap-2 rounded-xl border border-cyan-400/40 bg-cyan-400/10 px-4 py-2 text-sm font-semibold text-cyan-200 transition hover:bg-cyan-400/20"
            >
              <LogIn className="h-4 w-4" />
              <span>{t.nav.signIn}</span>
            </Link>
          )}
        </div>

        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          className="inline-flex items-center justify-center rounded-xl border border-slate-700/70 bg-obsidian-900 p-2 text-slate-200 md:hidden"
          aria-label="Toggle navigation menu"
          aria-expanded={mobileOpen}
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="border-t border-slate-800/80 bg-obsidian-950 px-4 py-4 md:hidden">
          <nav className="flex flex-col gap-1.5" aria-label="Mobile navigation">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setMobileOpen(false)}
                className={linkClass}
              >
                {item.label}
              </NavLink>
            ))}
            {user ? (
              <>
                {user.role === 'ADMIN' && (
                  <NavLink to="/admin" onClick={() => setMobileOpen(false)} className={linkClass}>
                    {t.nav.admin}
                  </NavLink>
                )}
                <NavLink to="/dashboard" onClick={() => setMobileOpen(false)} className={linkClass}>
                  {t.nav.dashboard}
                </NavLink>
                <NavLink to="/account" onClick={() => setMobileOpen(false)} className={linkClass}>
                  {t.nav.account} ({user.displayName})
                </NavLink>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="rounded-lg px-3 py-2 text-left text-sm font-medium text-rose-300 hover:bg-slate-800/70"
                >
                  {t.nav.signOut}
                </button>
              </>
            ) : (
              <NavLink to="/login" onClick={() => setMobileOpen(false)} className={linkClass}>
                {t.nav.signIn}
              </NavLink>
            )}
          </nav>

          <div className="mt-4 flex items-center justify-between border-t border-slate-800 pt-4">
            <span className="text-xs font-medium text-slate-400">Language</span>
            <div className="flex gap-1.5">
              {LOCALES.map((item) => (
                <button
                  key={item.code}
                  type="button"
                  onClick={() => setLocale(item.code)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                    locale === item.code
                      ? 'bg-cyan-400 text-obsidian-950'
                      : 'border border-slate-700 bg-obsidian-900 text-slate-300'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
