import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { AuthUser } from '@cardoso/shared';
import { fetchAuthMe, logoutAccount } from '../lib/api';

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  apiReachable: boolean;
  discordOAuthConfigured: boolean;
  discordRedirectUri: string;
  sessionExpiresAt: string | null;
  refreshAuth: () => Promise<void>;
  setAuthenticatedUser: (user: AuthUser | null, expiresAt?: string | null) => void;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [apiReachable, setApiReachable] = useState(false);
  const [discordOAuthConfigured, setDiscordOAuthConfigured] = useState(false);
  const [discordRedirectUri, setDiscordRedirectUri] = useState(
    'http://127.0.0.1:4000/api/auth/discord/callback'
  );
  const [sessionExpiresAt, setSessionExpiresAt] = useState<string | null>(null);

  const refreshAuth = useCallback(async () => {
    try {
      const data = await fetchAuthMe();
      setUser(data.authenticated ? data.user : null);
      setDiscordOAuthConfigured(data.discordOAuthConfigured);
      setDiscordRedirectUri(data.discordRedirectUri);
      setSessionExpiresAt(data.sessionExpiresAt);
      setApiReachable(true);
    } catch {
      setUser(null);
      setApiReachable(false);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshAuth();
  }, [refreshAuth]);

  const setAuthenticatedUser = useCallback(
    (nextUser: AuthUser | null, expiresAt: string | null = null) => {
      setUser(nextUser);
      setSessionExpiresAt(expiresAt);
      if (nextUser) {
        setApiReachable(true);
      }
    },
    []
  );

  const signOut = useCallback(async () => {
    try {
      await logoutAccount();
    } finally {
      setUser(null);
      setSessionExpiresAt(null);
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        apiReachable,
        discordOAuthConfigured,
        discordRedirectUri,
        sessionExpiresAt,
        refreshAuth,
        setAuthenticatedUser,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
