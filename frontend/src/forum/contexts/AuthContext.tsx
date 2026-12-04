/**
 * The forum UI's view of who is signed in.
 *
 * Host adapter (not from plant_id_community). The forum components call
 * `useAuth()` and expect plant_id_community's shape; this wraps the app's
 * own auth context (src/contexts/AuthContext.jsx) and returns that shape, so
 * the forum shares the app's login instead of keeping a second one.
 */
import { useCallback, useEffect, useMemo } from 'react';
import { useAuth as useAppAuth } from '../../contexts/AuthContext';
import { AUTH_BASE } from '../config/api';
import { noteDraftOwner, setSignedIn } from '../services/authService';
import type { User } from '../types/auth';

interface AppAuth {
  user: User | null;
  loading: boolean;
  isAuthenticated: boolean;
  checkAuth: () => Promise<void>;
}

export interface ForumAuth {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  /**
   * Ask the server who the cookies belong to right now. The forum calls this
   * around a write, because another tab may have signed in as someone else.
   * When the answer differs from what the app shows, the app's state is
   * reloaded to match.
   */
  revalidateIdentity: () => Promise<User | null>;
}

async function fetchCurrentUser(): Promise<User | null> {
  const response = await fetch(`${AUTH_BASE}/user/`, { credentials: 'include' });
  if (!response.ok) return null;
  const data: { user?: User } & Partial<User> = await response.json();
  return data.user ?? (typeof data.id === 'number' ? (data as User) : null);
}

export function useAuth(): ForumAuth {
  const app = useAppAuth() as AppAuth;
  const { user, loading, isAuthenticated, checkAuth } = app;

  // Tell the request layer whether there is a session to keep fresh.
  useEffect(() => {
    setSignedIn(isAuthenticated);
  }, [isAuthenticated]);

  const currentId = user?.id ?? null;
  // During render, not in an effect: a composer below reads its draft while
  // it mounts, which is before any effect here would run.
  noteDraftOwner(currentId);
  const revalidateIdentity = useCallback(async (): Promise<User | null> => {
    const current = await fetchCurrentUser();
    if ((current?.id ?? null) !== currentId) {
      await checkAuth();
    }
    return current;
  }, [currentId, checkAuth]);

  return useMemo(
    () => ({ user, isAuthenticated, isLoading: loading, revalidateIdentity }),
    [user, isAuthenticated, loading, revalidateIdentity]
  );
}
