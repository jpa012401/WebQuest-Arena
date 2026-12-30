import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api.ts';
import { messageOf } from './failure.ts';

/** Loads `path` now and whenever it changes. A null path loads nothing. */
export function useLoad<T>(path: string | null, token?: string) {
  const [state, setState] = useState<{ path: string | null; data: T | null; error: string | null }>({
    path: null,
    data: null,
    error: null,
  });
  const latest = useRef(0);

  const reload = useCallback(async () => {
    if (path === null) return;
    const request = ++latest.current;
    try {
      const data = await api<T>(path, { token });
      if (request === latest.current) setState({ path, data, error: null });
    } catch (error) {
      if (request === latest.current) setState({ path, data: null, error: messageOf(error) });
    }
  }, [path, token]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const current = state.path === path;
  return { data: current ? state.data : null, error: current ? state.error : null, reload };
}
