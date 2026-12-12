'use client';

import { useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api, forgetSession, maybeLoggedIn, onSessionLost } from '@/lib/api';
import type { Me, Session } from '@/lib/types';

type Status = 'loading' | 'guest' | 'user';

interface AuthValue {
  status: Status;
  user: Me | null;
  /** After login / register: the API already set the cookies, this stores the user. */
  signIn: (s: Session | { user: Me }) => void;
  /** Re-read /auth/me (after profile changes that affect it). */
  reload: () => Promise<Me | null>;
  /** Replace the stored user with a fresh copy returned by an endpoint. */
  setUser: (u: Me) => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthValue | null>(null);

/**
 * Who is signed in. Only client state lives here: pages read public content on the server,
 * so the cached HTML never contains anyone's name.
 */
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<Status>('loading');
  const [user, setUserState] = useState<Me | null>(null);
  const loaded = useRef(false);
  const qc = useQueryClient();
  const who = useRef<string | null | undefined>(undefined);

  const done = useCallback(
    (u: Me | null) => {
      // another person (or nobody) from now on: nothing cached for the previous one may show
      const id = u?.id ?? null;
      if (who.current !== undefined && who.current !== id) qc.clear();
      who.current = id;
      setUserState(u);
      setStatus(u ? 'user' : 'guest');
      document.documentElement.removeAttribute('data-auth');
    },
    [qc],
  );

  const reload = useCallback(async () => {
    if (!maybeLoggedIn()) {
      done(null);
      return null;
    }
    try {
      const me = await api<Me & { csrfToken: string }>('/auth/me');
      const { csrfToken: _t, ...u } = me;
      done(u);
      return u;
    } catch {
      done(null);
      return null;
    }
  }, [done]);

  useEffect(() => {
    if (loaded.current) return;
    loaded.current = true;
    void reload();
  }, [reload]);

  useEffect(() => onSessionLost(() => done(null)), [done]);

  const signIn = useCallback((s: Session | { user: Me }) => done(s.user), [done]);
  const setUser = useCallback((u: Me) => setUserState(u), []);

  const logout = useCallback(async () => {
    try {
      await api('/auth/logout', { method: 'POST' });
    } catch {
      // the cookies are cleared server-side when it works; forget locally either way
    }
    forgetSession();
    done(null);
  }, [done]);

  const value = useMemo(() => ({ status, user, signIn, reload, setUser, logout }), [status, user, signIn, reload, setUser, logout]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const v = useContext(AuthContext);
  if (!v) throw new Error('useAuth outside AuthProvider');
  return v;
}

export const fullName = (u: Pick<Me, 'firstNameFa' | 'lastNameFa'>) => `${u.firstNameFa} ${u.lastNameFa}`.trim();
