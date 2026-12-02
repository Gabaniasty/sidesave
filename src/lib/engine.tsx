import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { api, errorText, SgError, type SgState } from './sg';

type Engine = {
  state: SgState | null;
  offline: boolean;
  refresh: () => Promise<SgState | null>;
  /** POST and return the error message, or null when it worked. */
  act: (path: string, body?: unknown) => Promise<string | null>;
};

const Ctx = createContext<Engine | null>(null);

export function EngineProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SgState | null>(null);
  const [offline, setOffline] = useState(false);
  const busy = useRef(false);

  const refresh = useCallback(async () => {
    if (busy.current) return null;
    busy.current = true;
    try {
      const s = await api<SgState>('/api/state');
      // The engine's own updater installs official Save Garage releases, which would replace this app.
      // Engine updates come through this app's releases (scripts/update-engine.ps1) instead.
      const up = (s as { update?: { auto?: boolean } }).update;
      if (up?.auto) void api('/api/update/settings', { auto: false }).catch(() => {});
      setState(s);
      setOffline(false);
      return s;
    } catch {
      setOffline(true);
      return null;
    } finally {
      busy.current = false;
    }
  }, []);

  const act = useCallback(
    async (path: string, body: unknown = {}) => {
      try {
        const out = await api<any>(path, body);
        if (out && typeof out === 'object' && 'slots' in out && 'job' in out) setState(out as SgState);
        void refresh();
        return null;
      } catch (e) {
        const err = e instanceof SgError ? e : new SgError('request_failed');
        return errorText(err.code, err.detail);
      }
    },
    [refresh],
  );

  // Ask the engine twice a second while something is under way (a sign-in waiting for approval, or a
  // pairing / copy / send), so the screen moves on the moment it's done; once a second otherwise.
  const busyNow = state?.job?.status === 'running' || state?.garlic?.signin.status === 'waiting' || state?.garlic?.signin.status === 'starting';
  useEffect(() => {
    void refresh();
    const t = setInterval(() => void refresh(), busyNow ? 500 : 1000);
    return () => clearInterval(t);
  }, [refresh, busyNow]);

  return <Ctx.Provider value={{ state, offline, refresh, act }}>{children}</Ctx.Provider>;
}

export function useEngine() {
  const e = useContext(Ctx);
  if (!e) throw new Error('useEngine outside EngineProvider');
  return e;
}

/** GET once per key; returns {data, error, loading}. */
export function useLoad<T = any>(path: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!path) return;
    let live = true;
    setData(null);
    setError(null);
    api<T>(path)
      .then((d) => live && setData(d))
      .catch((e) => live && setError(errorText(e?.code, e?.detail)));
    return () => {
      live = false;
    };
  }, [path]);
  return { data, error, loading: !!path && !data && !error };
}
