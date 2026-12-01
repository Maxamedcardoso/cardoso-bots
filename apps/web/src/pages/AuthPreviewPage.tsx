import { ArrowRight, CheckCircle2, KeyRound, Lock, ShieldCheck, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { PlatformStatusResponse } from '@cardoso/shared';
import { fetchPlatformStatus } from '../lib/api';

export function AuthPreviewPage() {
  const [status, setStatus] = useState<PlatformStatusResponse | null>(null);
  const [apiReachable, setApiReachable] = useState(false);

  useEffect(() => {
    let active = true;
    fetchPlatformStatus().then((res) => {
      if (!active) return;
      setStatus(res.data);
      setApiReachable(res.apiReachable);
    });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="mx-auto max-w-5xl px-4 py-14 sm:px-6 lg:px-8">
      <div className="glass-panel p-8 sm:p-10">
        <div className="inline-flex items-center gap-2 rounded-full border border-cyan-400/35 bg-cyan-400/10 px-3.5 py-1 text-xs font-semibold text-cyan-200">
          <Lock className="h-3.5 w-3.5" />
          <span>Up Next · Phase 2 Authentication & Discord OAuth2</span>
        </div>

        <h1 className="mt-5 font-display text-3xl font-bold text-white sm:text-4xl">
          Real Authentication Starts in Phase 2 — Zero Fake Login Forms.
        </h1>

        <p className="mt-4 text-sm leading-relaxed text-slate-300 sm:text-base">
          CARDOSO BOTS follows strict engineering discipline: we never display nonfunctional login
          buttons or fake session cookies. Currently the platform is at{' '}
          <strong className="text-emerald-300">Phase {status?.currentPhase ?? 1} (Foundation)</strong>.
          Once you approve Phase 1, Phase 2 will activate real Discord OAuth2 sign-in, encrypted
          sessions, and verified server discovery.
        </p>

        <div className="mt-6 rounded-xl border border-slate-800 bg-obsidian-950/85 p-4 text-xs text-slate-300">
          <span className="font-mono font-semibold text-cyan-300">Live Backend Check: </span>
          {apiReachable
            ? `Connected to CARDOSO API v${status?.version} (${status?.environment}) — ${status?.totalBotsCataloged} modular bots cataloged.`
            : 'Running in static preview mode. Start both services via `npm run dev` to verify live API endpoints.'}
        </div>

        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          {[
            {
              icon: KeyRound,
              title: 'Discord OAuth2 + State Protection',
              desc: 'Cryptographic CSRF state validation, scoped identify & guilds permissions, and secure token handling.',
            },
            {
              icon: ShieldCheck,
              title: 'Password Hashing & HttpOnly Sessions',
              desc: 'Industry-standard hashing for local accounts, signed HttpOnly cookies, and explicit logout revocation.',
            },
            {
              icon: Users,
              title: 'Connected Discord Server Permissions',
              desc: 'Only displays servers where you hold real Manage Guild or Administrator rights — strict tenant isolation.',
            },
            {
              icon: CheckCircle2,
              title: 'RBAC for Customer vs. Admin Roles',
              desc: 'Clean separation between Customer Dashboard (Phase 6) and Administrator Dashboard (Phase 7).',
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="rounded-xl border border-slate-800 bg-obsidian-950/75 p-5"
              >
                <Icon className="h-5 w-5 text-cyan-400" />
                <h2 className="mt-3 font-display text-base font-bold text-white">{item.title}</h2>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-400">{item.desc}</p>
              </div>
            );
          })}
        </div>

        <div className="mt-8 flex flex-wrap gap-3 border-t border-slate-800 pt-6">
          <Link to="/marketplace" className="btn-primary">
            <span>Explore Bot Marketplace</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
          <Link to="/docs" className="btn-secondary">
            <span>Read Setup Documentation</span>
          </Link>
          <Link to="/contact" className="btn-secondary">
            <span>Test Live Support API</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
