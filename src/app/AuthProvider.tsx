import { useCallback, useMemo, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { authApi } from '../lib/api/auth';
import { ApiError, setCsrfToken } from '../lib/api/client';
import type { SessionResponse } from '../lib/api/types';
import { queryKeys } from '../lib/queryKeys';
import { AuthContext, type AuthContextValue } from './authContext';

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const query = useQuery<SessionResponse | null>({
    queryKey: queryKeys.session,
    queryFn: async () => {
      try {
        const session = await authApi.session();
        setCsrfToken(session.csrfToken);
        return session;
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) {
          setCsrfToken(null);
          return null;
        }
        throw error;
      }
    },
    retry: false,
    staleTime: 30_000,
  });

  const setSession = useCallback((session: SessionResponse | null) => {
    setCsrfToken(session?.csrfToken ?? null);
    queryClient.setQueryData(queryKeys.session, session);
    if (!session) {
      queryClient.clear();
    }
  }, [queryClient]);

  const logout = useCallback(async () => {
    await authApi.logout();
    setSession(null);
  }, [setSession]);

  const { refetch } = query;
  const refresh = useCallback(async () => {
    await refetch();
  }, [refetch]);

  const value = useMemo<AuthContextValue>(() => ({
    session: query.data ?? null,
    isLoading: query.isLoading,
    setSession,
    logout,
    refresh,
  }), [query.data, query.isLoading, setSession, logout, refresh]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
