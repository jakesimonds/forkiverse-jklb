// Auth Context for Forkiverse (Mastodon OAuth 2.0)
// Manages session state and token persistence.
// OAuth callback is processed in main.tsx BEFORE React renders (avoids StrictMode issues).

import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  type ReactNode,
} from 'react';
import type { UserProfile } from '../types';
import {
  startLogin,
  verifyToken,
  loadSessionFromStorage,
  signOutAndClearStorage,
  type MastodonSession,
} from './auth';

interface AuthContextValue {
  isInitializing: boolean;
  isLoading: boolean;
  agent: null;
  profile: UserProfile | null;
  session: MastodonSession | null;
  error: string | null;
  login: (handle: string) => Promise<void>;
  logout: () => Promise<void>;
  clearError: () => void;
  isAuthenticated: boolean;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

interface AuthProviderProps {
  children: ReactNode;
  /** Session from OAuth callback, processed before React mounted */
  preAuthSession?: MastodonSession | null;
}

export function AuthProvider({ children, preAuthSession }: AuthProviderProps) {
  const [isInitializing, setIsInitializing] = useState(true);
  const [isLoading, setIsLoading] = useState(false);
  const [session, setSession] = useState<MastodonSession | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [error, setError] = useState<string | null>(null);

  function accountToProfile(account: { id: string; acct: string; display_name: string; avatar: string; note?: string }): UserProfile {
    return {
      accountId: account.id,
      handle: account.acct,
      displayName: account.display_name || account.acct,
      avatar: account.avatar,
      description: account.note,
    };
  }

  // On mount: verify pre-auth session or load from localStorage
  useEffect(() => {
    let cancelled = false;

    async function initialize() {
      try {
        // Use pre-auth session from callback (already exchanged in main.tsx)
        // or fall back to localStorage
        const sessionToVerify = preAuthSession ?? loadSessionFromStorage();

        if (sessionToVerify) {
          const account = await verifyToken(sessionToVerify.instanceUrl, sessionToVerify.accessToken);
          if (cancelled) return;
          setSession(sessionToVerify);
          setProfile(accountToProfile(account));
        }
      } catch (err) {
        if (!cancelled) {
          // Token expired or verify failed — clear storage
          await signOutAndClearStorage();
          setError(err instanceof Error ? err.message : 'Authentication failed');
        }
      } finally {
        if (!cancelled) {
          setIsInitializing(false);
        }
      }
    }

    initialize();
    return () => { cancelled = true; };
  }, [preAuthSession]);

  const login = useCallback(async (handle: string) => {
    setError(null);
    setIsLoading(true);
    try {
      await startLogin(handle);
      // startLogin redirects — we won't reach here unless it throws
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
      setIsLoading(false);
    }
  }, []);

  const logout = useCallback(async () => {
    setIsLoading(true);
    try {
      await signOutAndClearStorage();
    } catch {
      // Best-effort revocation
    }
    setSession(null);
    setProfile(null);
    setError(null);
    setIsLoading(false);
  }, []);

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  const value: AuthContextValue = {
    isInitializing,
    isLoading,
    agent: null,
    profile,
    session,
    error,
    login,
    logout,
    clearError,
    isAuthenticated: session !== null,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
