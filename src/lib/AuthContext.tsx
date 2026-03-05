// Auth Context for Forkiverse (Mastodon)
// Phase 0: Always unauthenticated. Real auth added in Phase 4.

import {
  createContext,
  useContext,
  type ReactNode,
} from 'react';
import type { UserProfile } from '../types';

interface AuthContextValue {
  isInitializing: boolean;
  isLoading: boolean;
  agent: null;
  profile: UserProfile | null;
  session: null;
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
  const value: AuthContextValue = {
    isInitializing: false,
    isLoading: false,
    agent: null,
    profile: null,
    session: null,
    error: null,
    login: async () => {},
    logout: async () => {},
    clearError: () => {},
    isAuthenticated: false,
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
