import { ArrowRight, LayoutDashboard, PlusCircle, Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import { CARDOSO_BOTS } from '@cardoso/shared';
import { useAuth } from '../auth/AuthContext';
import { BotCard } from '../components/BotCard';
import { DISCORD_BOT_INVITE_URL } from '../config/invite';
import { useLanguage } from '../i18n/LanguageContext';

export function HomePage() {
  const { t } = useLanguage();
  const { user } = useAuth();
  const featuredBots = CARDOSO_BOTS.slice(0, 6);

  const steps = [
    { num: '01', title: t.sections.step1Title, desc: t.sections.step1Desc },
    { num: '02', title: t.sections.step2Title, desc: t.sections.step2Desc },
    { num: '03', title: t.sections.step3Title, desc: t.sections.step3Desc },
  ];

  return (
    <div className="relative">
      {/* Clean MEE6-style Hero */}
      <section className="grid-backdrop relative overflow-hidden border-b border-slate-800/70">
        <div className="mx-auto max-w-5xl px-4 pb-20 pt-20 text-center sm:px-6 sm:pt-28 lg:px-8">
          <div className="inline-flex items-center gap-2 rounded-full border border-cyan-400/35 bg-cyan-400/10 px-4 py-1.5 text-xs font-semibold tracking-wide text-cyan-200">
            <Sparkles className="h-3.5 w-3.5 text-cyan-300" />
            <span>{t.hero.badge}</span>
          </div>

          <h1 className="mt-7 font-display text-4xl font-bold tracking-tight text-white sm:text-6xl lg:text-7xl">
            {t.hero.titleLine1}{' '}
            <span className="bg-gradient-to-r from-cyan-300 via-sky-400 to-indigo-400 bg-clip-text text-transparent">
              {t.hero.titleLine2}
            </span>
          </h1>

          <p className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-slate-300 sm:text-lg">
            {t.hero.subtitle}
          </p>

          <div className="mt-10 flex flex-col items-center justify-center gap-3.5 sm:flex-row">
            <a
              href={DISCORD_BOT_INVITE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-primary w-full px-7 py-3.5 text-base sm:w-auto"
            >
              <PlusCircle className="h-5 w-5" />
              <span>{t.hero.ctaAddDiscord}</span>
            </a>

            <Link
              to={user ? '/dashboard' : '/login'}
              className="btn-secondary w-full px-7 py-3.5 text-base sm:w-auto"
            >
              <LayoutDashboard className="h-5 w-5" />
              <span>{t.hero.ctaDashboard}</span>
            </Link>
          </div>

          {/* Crisp 3-Stat Strip */}
          <div className="mx-auto mt-14 grid max-w-3xl grid-cols-3 gap-4">
            {[
              { value: '10', label: t.hero.statBots, accent: 'text-cyan-300' },
              { value: 'SO · EN · AR', label: t.hero.statLanguages, accent: 'text-sky-300' },
              { value: 'Free', label: t.hero.statFree, accent: 'text-emerald-300' },
            ].map((stat) => (
              <div key={stat.label} className="glass-panel p-4 sm:p-5">
                <p className={`font-display text-xl font-bold sm:text-3xl ${stat.accent}`}>
                  {stat.value}
                </p>
                <p className="mt-1 text-xs font-medium text-slate-400">{stat.label}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Plugins Showcase */}
      <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h2 className="font-display text-3xl font-bold text-white sm:text-4xl">
              {t.sections.ecosystemHeading}
            </h2>
            <p className="mt-2 max-w-xl text-slate-400">{t.sections.ecosystemSubheading}</p>
          </div>
          <Link to="/marketplace" className="btn-secondary shrink-0">
            <span>{t.sections.viewAllBots}</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="mt-10 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {featuredBots.map((bot) => (
            <BotCard key={bot.id} bot={bot} />
          ))}
        </div>
      </section>

      {/* 3 Simple Steps */}
      <section className="border-y border-slate-800/70 bg-obsidian-900/40 py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="text-center">
            <h2 className="font-display text-3xl font-bold text-white sm:text-4xl">
              {t.sections.stepsHeading}
            </h2>
            <p className="mx-auto mt-2 max-w-xl text-slate-400">{t.sections.stepsSubheading}</p>
          </div>

          <div className="mt-12 grid gap-6 md:grid-cols-3">
            {steps.map((step) => (
              <div key={step.num} className="glass-panel p-6">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-400/15 font-mono text-sm font-bold text-cyan-300 ring-1 ring-cyan-400/30">
                  {step.num}
                </span>
                <h3 className="mt-5 font-display text-xl font-bold text-white">{step.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-400">{step.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Bottom CTA Banner */}
      <section className="mx-auto max-w-5xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="glass-panel relative overflow-hidden p-8 text-center sm:p-12">
          <h2 className="font-display text-3xl font-bold text-white sm:text-4xl">
            {t.sections.ctaHeading}
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-slate-300">{t.sections.ctaSubheading}</p>
          <div className="mt-8 flex flex-col items-center justify-center gap-3.5 sm:flex-row">
            <a
              href={DISCORD_BOT_INVITE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-primary w-full px-7 py-3.5 sm:w-auto"
            >
              <PlusCircle className="h-5 w-5" />
              <span>{t.hero.ctaAddDiscord}</span>
            </a>
            <Link to="/marketplace" className="btn-secondary w-full px-7 py-3.5 sm:w-auto">
              <span>{t.hero.ctaMarketplace}</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
