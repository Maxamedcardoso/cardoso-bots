import {
  AlertCircle,
  CheckCircle2,
  KeyRound,
  LogIn,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { CodeBlock } from '../components/CodeBlock';
import { loginAccount, registerAccount } from '../lib/api';

type AuthMode = 'login' | 'register';

export function LoginPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user, loading, discordOAuthConfigured, discordRedirectUri, setAuthenticatedUser } =
    useAuth();

  const initialMode: AuthMode = location.pathname === '/register' ? 'register' : 'login';
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const oauthError = searchParams.get('oauth_error');

  useEffect(() => {
    setMode(location.pathname === '/register' ? 'register' : 'login');
    setError(null);
  }, [location.pathname]);

  useEffect(() => {
    if (!loading && user) {
      navigate('/account', { replace: true });
    }
  }, [loading, user, navigate]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      if (mode === 'register') {
        const result = await registerAccount({ displayName, email, password });
        setAuthenticatedUser(result.user, result.sessionExpiresAt);
      } else {
        const result = await loginAccount({ email, password });
        setAuthenticatedUser(result.user, result.sessionExpiresAt);
      }
      navigate('/account', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8">
      <div className="grid gap-8 lg:grid-cols-12">
        {/* Left: Real Email/Password Auth Card */}
        <div className="glass-panel p-7 sm:p-9 lg:col-span-7">
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/35 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-300">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>Phase 2 Authentication · Scrypt + HttpOnly Sessions</span>
          </div>

          <h1 className="mt-4 font-display text-3xl font-bold text-white">
            {mode === 'register' ? 'Create Your CARDOSO Account' : 'Sign In to CARDOSO BOTS'}
          </h1>
          <p className="mt-2 text-sm text-slate-400">
            {mode === 'register'
              ? 'Create a secure account to link your Discord profile and verify your manageable servers.'
              : 'Sign in with your CARDOSO credentials or continue with Discord OAuth2.'}
          </p>

          {/* Mode Toggle Tabs */}
          <div className="mt-6 grid grid-cols-2 gap-2 rounded-xl border border-slate-800 bg-obsidian-950 p-1">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`inline-flex items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-semibold transition ${
                mode === 'login'
                  ? 'bg-cyan-400 text-obsidian-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <LogIn className="h-4 w-4" />
              <span>Sign In</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`inline-flex items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-semibold transition ${
                mode === 'register'
                  ? 'bg-cyan-400 text-obsidian-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <UserPlus className="h-4 w-4" />
              <span>Create Account</span>
            </button>
          </div>

          {oauthError && (
            <div
              role="alert"
              className="mt-5 flex items-start gap-2 rounded-xl border border-amber-400/45 bg-amber-500/10 p-3.5 text-xs text-amber-200"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
              <span>Discord OAuth2 returned an error: {oauthError}</span>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="mt-5 flex items-start gap-2 rounded-xl border border-rose-400/45 bg-rose-500/10 p-3.5 text-sm text-rose-200"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            {mode === 'register' && (
              <div>
                <label htmlFor="auth-display-name" className="block text-xs font-semibold text-slate-300">
                  Display Name
                </label>
                <input
                  id="auth-display-name"
                  type="text"
                  required
                  minLength={2}
                  maxLength={60}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Mohamed Cardoso"
                  className="mt-1.5 w-full rounded-xl border border-slate-700/80 bg-obsidian-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none focus:ring-2 focus:ring-cyan-400/30"
                />
              </div>
            )}

            <div>
              <label htmlFor="auth-email" className="block text-xs font-semibold text-slate-300">
                Email Address
              </label>
              <input
                id="auth-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@community.org"
                className="mt-1.5 w-full rounded-xl border border-slate-700/80 bg-obsidian-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none focus:ring-2 focus:ring-cyan-400/30"
              />
            </div>

            <div>
              <label htmlFor="auth-password" className="block text-xs font-semibold text-slate-300">
                Password
              </label>
              <input
                id="auth-password"
                type="password"
                required
                minLength={mode === 'register' ? 8 : 1}
                autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={
                  mode === 'register' ? 'At least 8 characters with letters & numbers' : 'Your password'
                }
                className="mt-1.5 w-full rounded-xl border border-slate-700/80 bg-obsidian-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none focus:ring-2 focus:ring-cyan-400/30"
              />
              {mode === 'register' && (
                <p className="mt-1.5 text-[11px] text-slate-400">
                  Hashed with memory-hard <code className="font-mono text-cyan-300">scrypt</code> +
                  random salt. Plaintext passwords are never stored.
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="btn-primary w-full disabled:cursor-not-allowed disabled:opacity-60"
            >
              {mode === 'register' ? <UserPlus className="h-4 w-4" /> : <LogIn className="h-4 w-4" />}
              <span>
                {submitting
                  ? mode === 'register'
                    ? 'Creating account...'
                    : 'Signing in...'
                  : mode === 'register'
                    ? 'Create Secure Account'
                    : 'Sign In'}
              </span>
            </button>
          </form>
        </div>

        {/* Right: Real Discord OAuth2 Panel */}
        <aside className="space-y-6 lg:col-span-5">
          <div className="glass-panel p-6 sm:p-7">
            <div className="flex items-center gap-2 text-indigo-300">
              <KeyRound className="h-5 w-5" />
              <h2 className="font-display text-xl font-bold text-white">Discord OAuth2</h2>
            </div>

            {discordOAuthConfigured ? (
              <>
                <p className="mt-2 text-sm leading-relaxed text-slate-300">
                  Discord OAuth2 is active on this server. Authorize with Discord to sign in and
                  automatically verify the servers where you hold Owner, Administrator, or Manage
                  Server rights.
                </p>
                <a
                  href="/api/auth/discord?redirectTo=/account"
                  className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-500 px-5 py-3 text-sm font-semibold text-white transition hover:bg-indigo-400"
                >
                  <KeyRound className="h-4 w-4" />
                  <span>Continue with Discord</span>
                </a>
              </>
            ) : (
              <>
                <p className="mt-2 text-sm leading-relaxed text-slate-300">
                  Discord OAuth2 endpoints are live, but{' '}
                  <code className="font-mono text-cyan-300">DISCORD_CLIENT_ID</code> and{' '}
                  <code className="font-mono text-cyan-300">DISCORD_CLIENT_SECRET</code> are not yet
                  set in your local <code className="font-mono text-cyan-300">.env</code> file.
                </p>
                <p className="mt-2 text-xs text-slate-400">
                  You can register with email & password right now, or add a free Discord Developer
                  Application in 2 minutes using this Redirect URI:
                </p>
                <div className="mt-4 space-y-3">
                  <CodeBlock title="Discord OAuth2 Redirect URI" code={discordRedirectUri} />
                  <CodeBlock
                    title=".env Discord OAuth2 Keys"
                    code={`DISCORD_CLIENT_ID=your_discord_app_client_id\nDISCORD_CLIENT_SECRET=your_discord_app_client_secret\nDISCORD_REDIRECT_URI=${discordRedirectUri}`}
                  />
                </div>
              </>
            )}
          </div>

          <div className="glass-panel p-6">
            <h3 className="font-display text-base font-bold text-white">Active Phase 2 Protections</h3>
            <ul className="mt-3 space-y-2.5 text-xs text-slate-300">
              {[
                'HttpOnly + SameSite=Lax session cookies (SHA-256 hashed in store)',
                'Single-use cryptographic CSRF state validation for Discord OAuth2',
                'AES-256-GCM authenticated encryption for stored Discord tokens',
                'BigInt permission check restricting server list to Owner / Admin / Manage Guild',
              ].map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
            <Link
              to="/docs#security"
              className="mt-4 inline-block text-xs font-semibold text-cyan-300 hover:text-cyan-200"
            >
              Read full Security & Privacy Policy -&gt;
            </Link>
          </div>
        </aside>
      </div>
    </div>
  );
}
