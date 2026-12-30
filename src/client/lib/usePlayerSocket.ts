import { useCallback, useEffect, useRef, useState } from 'react';
import type { Replies, RequestName, RequestPayload } from '../../shared/contracts/events.ts';
import type { LeaderboardEntry, LobbyPlayer, PlayState, RaceEntry } from '../../shared/contracts/game.ts';
import { openSocket, refusalCode, request, type GameSocket } from './request.ts';
import { playerToken } from './playerToken.ts';

export type PlayerStatus = 'connecting' | 'online' | 'offline' | 'superseded' | 'replaced' | 'removed';

export type PlayerConnection = {
  state: PlayState | null;
  /** Add to Date.now() to get the server's clock. */
  clockOffset: number;
  status: PlayerStatus;
  players: LobbyPlayer[];
  leaderboard: LeaderboardEntry[];
  race: RaceEntry[];
  ask: <E extends RequestName>(event: E, payload: RequestPayload<E>) => Promise<Replies[E]>;
  /** Fetches the state again. Never throws: a lost connection refreshes when it is back. */
  refresh: () => Promise<void>;
  useThisTab: () => void;
};

/** One live connection for the student with this token. */
export function usePlayerSocket(token: string): PlayerConnection {
  const socket = useRef<GameSocket | null>(null);
  const [status, setStatus] = useState<PlayerStatus>('connecting');
  const [snapshot, setSnapshot] = useState<{ state: PlayState; clockOffset: number } | null>(null);
  const [players, setPlayers] = useState<LobbyPlayer[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [race, setRace] = useState<RaceEntry[]>([]);

  const ask = useCallback<PlayerConnection['ask']>(async (event, payload) => {
    const reply = await request(socket.current, event, payload);
    if (event === 'play:state' || event === 'play:next') {
      const state = reply as PlayState;
      setSnapshot({ state, clockOffset: state.serverNow - Date.now() });
    }
    return reply;
  }, []);

  const refresh = useCallback(async () => {
    try {
      await ask('play:state', {});
    } catch {
      // The next connect or status message asks again.
    }
  }, [ask]);

  useEffect(() => {
    const s = openSocket({ token });
    socket.current = s;
    let over = false;
    const finish = (last: PlayerStatus) => {
      over = true;
      setStatus(last);
    };
    const removed = () => {
      // Another tab may already have started over with a new player. That one stays.
      if (playerToken.get()?.token === token) {
        playerToken.clear();
        finish('removed');
      } else finish('replaced');
    };

    s.on('connect', () => {
      over = false;
      setStatus('online');
      void refresh();
    });
    s.on('disconnect', (reason) => {
      if (over) return;
      setStatus('offline');
      if (reason === 'io server disconnect') s.connect();
    });
    s.on('connect_error', (error) => {
      if (refusalCode(error) === 'INVALID_TOKEN') removed();
      else setStatus('offline');
    });
    s.on('player:removed', removed);
    s.on('player:replaced', () => finish('replaced'));
    s.on('tab:superseded', () => finish('superseded'));
    s.on('session:status', () => void refresh());
    s.on('room:players', (message) => setPlayers(message.players));
    s.on('leaderboard', (message) => setLeaderboard(message.entries));
    s.on('race', (message) => setRace(message.entries));
    s.connect();
    return () => {
      over = true;
      s.disconnect();
      s.removeAllListeners();
    };
  }, [token, refresh]);

  const useThisTab = useCallback(() => {
    setStatus('connecting');
    socket.current?.connect();
  }, []);

  return {
    state: snapshot?.state ?? null,
    clockOffset: snapshot?.clockOffset ?? 0,
    status,
    players,
    leaderboard,
    race,
    ask,
    refresh,
    useThisTab,
  };
}
