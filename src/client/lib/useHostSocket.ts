import { useCallback, useEffect, useRef, useState } from 'react';
import type { HostView } from '../../shared/contracts/game.ts';
import type { SessionAction } from '../../shared/rules/session.ts';
import { HOST_SIGNED_OUT, messageOf } from './failure.ts';
import { openSocket, refusalCode, request, type GameSocket } from './request.ts';

/** The live view of one session, or nothing while `code` is null. */
export function useHostSocket(code: string | null) {
  const socket = useRef<GameSocket | null>(null);
  const watched = useRef(code);
  const [view, setView] = useState<HostView | null>(null);
  const [online, setOnline] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const watch = useCallback(async () => {
    const wanted = watched.current;
    if (!wanted || !socket.current?.connected) return;
    try {
      const reply = await request(socket.current, 'host:watch', { code: wanted });
      if (watched.current !== wanted) return;
      setView(reply);
      setError(null);
    } catch (failure) {
      if (watched.current === wanted) setError(messageOf(failure));
    }
  }, []);

  useEffect(() => {
    const s = openSocket({ host: true });
    socket.current = s;
    s.on('connect', () => {
      setOnline(true);
      void watch();
    });
    s.on('disconnect', () => setOnline(false));
    s.on('connect_error', (refused) => {
      if (refusalCode(refused) === 'HOST_ONLY') window.dispatchEvent(new Event(HOST_SIGNED_OUT));
    });
    s.on('host:view', (next) => {
      if (next.session.code === watched.current) setView(next);
    });
    s.connect();
    return () => {
      s.disconnect();
      s.removeAllListeners();
    };
  }, [watch]);

  useEffect(() => {
    watched.current = code;
    void watch();
  }, [code, watch]);

  const act = useCallback(
    (action: SessionAction) => request(socket.current, 'host:action', { code: watched.current ?? '', action }),
    [],
  );
  const kick = useCallback(
    (playerId: string) => request(socket.current, 'host:kick', { code: watched.current ?? '', playerId }),
    [],
  );
  const current = view?.session.code === code ? view : null;
  return { view: current, online, error, act, kick };
}
