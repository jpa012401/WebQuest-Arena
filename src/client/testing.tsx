import { render } from '@testing-library/react';
import type { ReactElement } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { vi } from 'vitest';
import type { PlayState } from '../shared/contracts/game.ts';
import { announcerProps } from './lib/announce.ts';
import type { PlayerConnection } from './lib/usePlayerSocket.ts';
import { PlayerContext } from './pages/PlayerLayout.tsx';
import { ToastProvider } from './components/Toast.tsx';

export const playState = (over: Partial<PlayState> = {}): PlayState => ({
  phase: 'lobby',
  paused: false,
  serverNow: Date.now(),
  session: { code: 'ABCDEF', name: 'Class 1', realms: [1, 2], showLeaderboard: true },
  player: { id: 'ann', nickname: 'Ann', avatar: '🧙', xp: 0, streak: 0 },
  progress: { realm: 1, inRealm: 1, realmTotal: 2, overall: 0, total: 3 },
  question: null,
  result: null,
  ...over,
});

export const connection = (over: Partial<PlayerConnection> = {}): PlayerConnection => ({
  state: playState(),
  clockOffset: 0,
  status: 'online',
  players: [{ id: 'ann', nickname: 'Ann', avatar: '🧙' }],
  leaderboard: [],
  race: [],
  ask: vi.fn().mockResolvedValue(null),
  refresh: vi.fn().mockResolvedValue(undefined),
  useThisTab: vi.fn(),
  ...over,
});

/** Shows a page at `path`. Every other address shows its own path as text. */
export function renderAt(path: string, page: ReactElement, player: PlayerConnection = connection(), search = '') {
  const tree = (value: PlayerConnection) => (
    <ToastProvider>
      <div {...announcerProps} />
      <MemoryRouter initialEntries={[path + search]}>
        <PlayerContext value={value}>
          <Routes>
            <Route path={path} element={page} />
            {['/', '/lobby', '/play', '/review', '/host', '/host/login'].filter((p) => p !== path).map((p) => (
              <Route key={p} path={p} element={<p>went to {p}</p>} />
            ))}
          </Routes>
        </PlayerContext>
      </MemoryRouter>
    </ToastProvider>
  );
  const view = render(tree(player));
  return { ...view, update: (next: PlayerConnection) => view.rerender(tree(next)) };
}

type Handler = (body: unknown, init: RequestInit) => { status?: number; body: unknown };

/** Answers `fetch` by "METHOD /path". Returns the calls made. */
export function fakeApi(routes: Record<string, Handler>) {
  const calls: { route: string; body: unknown }[] = [];
  vi.stubGlobal('fetch', (path: string, init: RequestInit = {}) => {
    const route = `${init.method ?? 'GET'} ${path}`;
    const body: unknown = typeof init.body === 'string' ? JSON.parse(init.body) : undefined;
    calls.push({ route, body });
    if (!(route in routes)) return Promise.reject(new Error(`No fake for ${route}`));
    const reply = routes[route](body, init);
    const status = reply.status ?? 200;
    return Promise.resolve(new Response(status === 204 ? null : JSON.stringify(reply.body), { status }));
  });
  return calls;
}
