import { createContext, useContext } from 'react';
import type { SessionResponse } from '../lib/api/types';

export interface AuthContextValue {
  session: SessionResponse | null;
  isLoading: boolean;
  setSession: (session: SessionResponse | null) => void;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return value;
}
