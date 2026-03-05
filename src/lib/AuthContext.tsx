// Auth Context for Forkiverse (Mastodon OAuth 2.0)
// Manages OAuth callback handling, token persistence, and session state.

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
  handleOAuthCallback,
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
}

export function AuthProvider({ children }: AuthProviderProps) {
  const [isInitializing, setIsInitializing] = useState(true);
  const [isLoading, setIsLoading] = useState(false);
  const [session, setSession] = useState<MastodonSession | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Convert MastodonAccount to UserProfile
  function accountToProfile(account: { id: string; acct: string; display_name: string; avatar: string; note?: string }): UserProfile {
    return {
      accountId: account.id,
      handle: account.acct,
      displayName: account.display_name || account.acct,
      avatar: account.avatar,
      description: account.note,
    };
  }

  // On mount: check for OAuth callback, then check for existing session
  useEffect(() => {
    let cancelled = false;

    async function initialize() {
      try {
        // Check for OAuth callback (code + state in URL params)
        const url = new URL(window.location.href);
        const code = url.searchParams.get('code');
        const state = url.searchParams.get('state');

        if (code && state) {
          // We're returning from Mastodon authorization — exchange code for token
          const newSession = await handleOAuthCallback(code, state);

          // Clean up URL params
          url.searchParams.delete('code');
          url.searchParams.delete('state');
          window.history.replaceState({}, '', url.pathname + url.hash);

          if (cancelled) return;

          // Verify token and get profile
          const account = await verifyToken(newSession.instanceUrl, newSession.accessToken);
          if (cancelled) return;

          setSession(newSession);
          setProfile(accountToProfile(account));
          setIsInitializing(false);
          return;
        }

        // No callback — check for existing session in localStorage
        const existingSession = loadSessionFromStorage();
        if (existingSession) {
          try {
            const account = await verifyToken(existingSession.instanceUrl, existingSession.accessToken);
            if (cancelled) return;
            setSession(existingSession);
            setProfile(accountToProfile(account));
          } catch {
            // Token expired or invalid — clear it
            await signOutAndClearStorage();
          }
        }
      } catch (err) {
        if (!cancelled) {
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
  }, []);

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
