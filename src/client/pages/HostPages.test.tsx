// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeEach, expect, test, vi, type Mock } from 'vitest';
import type { HostPlayer, HostView, Session, SessionSummary } from '../../shared/contracts/game.ts';
import { ToastProvider } from '../components/Toast.tsx';
import { fakeApi } from '../testing.tsx';
import { HostLoginPage } from './HostLoginPage.tsx';
import { HostPage } from './HostPage.tsx';
import { RequireHost } from './RequireHost.tsx';

type Live = { view: HostView | null; online: boolean; error: string | null; act: Mock; kick: Mock };
const live = vi.hoisted((): Live => ({ view: null, online: true, error: null, act: vi.fn(), kick: vi.fn() }));
vi.mock('../lib/useHostSocket.ts', () => ({ useHostSocket: () => live }));

beforeEach(() => {
  Object.assign(live, { view: null, online: true, error: null });
  live.act.mockReset().mockResolvedValue({});
  live.kick.mockReset().mockResolvedValue(null);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const session = (over: Partial<Session> = {}): Session => ({
  code: 'ABCDEF', name: 'Class 1', status: 'waiting', createdAt: 0, startedAt: null, endedAt: null,
  settings: { enabledRealms: [1, 2], timeLimit: 'question', showLeaderboard: true }, ...over,
});
const player = (over: Partial<HostPlayer> = {}): HostPlayer => ({
  id: 'ann', nickname: 'Ann', avatar: '🧙', realm: 1, overall: 0, total: 20, status: 'waiting', xp: 0, correct: 0,
  answered: 0, connected: true, ...over,
});
const view = (over: Partial<HostView> = {}): HostView => ({
  session: session(), players: [player()], leaderboard: [], questionCount: 20, ...over,
});

const ME = { 'GET /api/host/me': () => ({ body: { isHost: true, addresses: ['http://192.168.1.5:3000'] } }) };
const NO_SESSIONS = { ...ME, 'GET /api/host/sessions': () => ({ body: [] }) };

const show = (path: string) =>
  render(
    <ToastProvider>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/host/login" element={<HostLoginPage />} />
          <Route element={<RequireHost />}>
            <Route path="/host" element={<HostPage />} />
            <Route path="/host/questions" element={<p>questions page</p>} />
          </Route>
        </Routes>
      </MemoryRouter>
    </ToastProvider>,
  );

const button = (name: string | RegExp) => screen.queryByRole<HTMLButtonElement>('button', { name });
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));

async function showSession(value: HostView) {
  live.view = value;
  fakeApi(NO_SESSIONS);
  show('/host?code=ABCDEF');
  await screen.findByText('Room Code:');
}

test('a visitor signs in with the PIN and lands on the page they wanted', async () => {
  const user = userEvent.setup();
  let isHost = false;
  const calls = fakeApi({
    'GET /api/host/me': () => ({ body: isHost ? { isHost, addresses: [] } : { isHost } }),
    'POST /api/host/login': (body) => {
      isHost = (body as { pin: string }).pin === '123456';
      if (isHost) return { body: { isHost, addresses: [] } };
      return { status: 401, body: { error: { code: 'WRONG_PIN', message: "That PIN isn't right." } } };
    },
  });
  show('/host/questions');
  await user.type(await screen.findByLabelText('Host PIN'), '111111{Enter}');
  expect((await screen.findByRole('alert')).textContent).toBe("That PIN isn't right.");
  await user.clear(screen.getByLabelText('Host PIN'));
  await user.type(screen.getByLabelText('Host PIN'), '123456{Enter}');
  expect(await screen.findByText('questions page')).toBeTruthy();
  expect(calls.at(-2)?.body ?? calls.at(-1)?.body).toEqual({ pin: '123456' });
});

test('a locked device sees how long to wait', async () => {
  const message = 'Too many wrong tries. Wait a minute, then try again.';
  fakeApi({ 'POST /api/host/login': () => ({ status: 429, body: { error: { code: 'LOCKED', message } } }) });
  show('/host/login');
  await userEvent.setup().type(screen.getByLabelText('Host PIN'), '1{Enter}');
  expect(await screen.findByText(message)).toBeTruthy();
});

test('a refused request while on a page leads to the login', async () => {
  let isHost = true;
  fakeApi({
    'GET /api/host/me': () => ({ body: isHost ? { isHost, addresses: [] } : { isHost } }),
    'GET /api/host/sessions': () => {
      isHost = false;
      return { status: 401, body: { error: { code: 'HOST_ONLY', message: 'Enter the host PIN first.' } } };
    },
  });
  show('/host');
  expect(await screen.findByLabelText('Host PIN')).toBeTruthy();
});

test('creates a session with each question on its own time limit by default', async () => {
  const user = userEvent.setup();
  const calls = fakeApi({ ...NO_SESSIONS, 'POST /api/host/sessions': () => ({ status: 201, body: session() }) });
  show('/host');
  await user.click(await screen.findByRole('button', { name: '+ Create New Session' }));
  const limit = screen.getByLabelText<HTMLSelectElement>('Question Time Limit');
  expect([...limit.options].map((o) => o.text)).toEqual([
    "Each question's own limit", '15 seconds', '30 seconds', '45 seconds', '60 seconds', 'No limit',
  ]);
  await user.type(screen.getByLabelText('Session Name'), 'Week 1');
  await user.click(screen.getByLabelText(/Script Citadel/));
  live.view = view();
  await user.click(screen.getByRole('button', { name: 'Create Session' }));
  await screen.findByText('Room Code:');
  expect(calls.find((c) => c.route === 'POST /api/host/sessions')?.body).toEqual({
    name: 'Week 1',
    settings: { enabledRealms: [1, 2, 3, 4, 5, 7, 8, 9], timeLimit: 'question', showLeaderboard: true },
  });
});

test.each([
  ['No limit', null],
  ['45 seconds', 45],
])('the time limit "%s" is sent as %s', async (label, value) => {
  const user = userEvent.setup();
  const calls = fakeApi({ ...NO_SESSIONS, 'POST /api/host/sessions': () => ({ status: 201, body: session() }) });
  show('/host');
  await user.click(await screen.findByRole('button', { name: '+ Create New Session' }));
  await user.type(screen.getByLabelText('Session Name'), 'W');
  await user.selectOptions(screen.getByLabelText('Question Time Limit'), label);
  await user.click(screen.getByRole('button', { name: 'Create Session' }));
  await waitFor(() => expect(calls.some((c) => c.route.startsWith('POST'))).toBe(true));
  expect(calls.find((c) => c.route.startsWith('POST'))?.body).toMatchObject({ settings: { timeLimit: value } });
});

test('refuses a session without realms', async () => {
  const user = userEvent.setup();
  const calls = fakeApi(NO_SESSIONS);
  show('/host');
  await user.click(await screen.findByRole('button', { name: '+ Create New Session' }));
  await user.type(screen.getByLabelText('Session Name'), 'Week 1');
  for (const box of within(screen.getByRole('group', { name: 'Enabled Realms' })).getAllByRole('checkbox')) await user.click(box);
  await user.click(screen.getByRole('button', { name: 'Create Session' }));
  expect(screen.getByText('Choose at least one realm.')).toBeTruthy();
  expect(calls.some((c) => c.route.startsWith('POST'))).toBe(false);
});

test('shows the real addresses and copies the room code', async () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal('navigator', { clipboard: { writeText } });
  await showSession(view());
  expect(screen.getByText('http://192.168.1.5:3000')).toBeTruthy();
  expect(document.body.textContent).not.toContain('localhost');
  click('Copy');
  expect(await screen.findByText('Room code copied!')).toBeTruthy();
  expect(writeText).toHaveBeenCalledWith('ABCDEF');
});

test('without clipboard access it selects the code', async () => {
  vi.stubGlobal('navigator', { clipboard: undefined });
  await showSession(view());
  click('Copy');
  expect(await screen.findByText(/selected/)).toBeTruthy();
  expect(getSelection()?.toString()).toBe('ABCDEF');
});

test('starting needs a player', async () => {
  await showSession(view({ players: [] }));
  expect(button('START GAME')?.disabled).toBe(true);
  cleanup();
  await showSession(view());
  click('START GAME');
  expect(live.act).toHaveBeenCalledWith('start');
});

test.each([
  ['waiting', ['START GAME']],
  ['active', ['PAUSE GAME', 'END GAME']],
  ['paused', ['RESUME GAME', 'END GAME']],
  ['completed', []],
] as const)('a session that is %s offers %j', async (status, expected) => {
  await showSession(view({ session: session({ status, startedAt: status === 'waiting' ? null : 1 }) }));
  const names = ['START GAME', 'PAUSE GAME', 'RESUME GAME', 'END GAME'];
  expect(names.filter((name) => button(name))).toEqual(expected);
});

test('ending and kicking ask first', async () => {
  await showSession(view({ session: session({ status: 'active', startedAt: 1 }) }));
  click('END GAME');
  expect(live.act).not.toHaveBeenCalled();
  click('End game');
  expect(live.act).toHaveBeenCalledWith('end');
  click('Remove Ann');
  expect(live.kick).not.toHaveBeenCalled();
  click('Kick Player');
  expect(live.kick).toHaveBeenCalledWith('ann');
});

test('says why an action was refused', async () => {
  const { Failure } = await import('../lib/failure.ts');
  live.act.mockRejectedValue(new Failure('NO_QUESTIONS', 'There are no questions in these realms.'));
  await showSession(view());
  click('START GAME');
  expect(await screen.findByText('There are no questions in these realms.')).toBeTruthy();
});

test('shows who is connected, the numbers and the race', async () => {
  const players = [
    player({ status: 'playing', overall: 5, xp: 40, realm: 2 }),
    player({ id: 'bob', nickname: '<i>Bob</i>', connected: false, status: 'playing', xp: 21 }),
    player({ id: 'cat', nickname: 'Cat', status: 'finished', xp: 90, overall: 20 }),
  ];
  await showSession(view({ session: session({ status: 'active', startedAt: 1 }), players }));
  const list = within(screen.getByRole('region', { name: 'Players' }));
  expect(list.getAllByText('Disconnected')).toHaveLength(1);
  expect(list.getByText('<i>Bob</i>')).toBeTruthy();
  const stats = screen.getByRole('region', { name: 'Quick stats' }).textContent;
  expect(stats).toContain('2Playing');
  expect(stats).toContain('1Finished');
  expect(stats).toContain('50Avg XP');
  expect(stats).toContain('20Questions');
  const race = within(screen.getByRole('region', { name: 'Quest map' }));
  expect(race.getByRole('listitem', { name: 'Style Sanctuary: 1 player' })).toBeTruthy();
  expect(race.getByRole('listitem', { name: 'Finish: 1 player' })).toBeTruthy();
});

test('says when the live connection is lost', async () => {
  live.online = false;
  await showSession(view());
  expect(screen.getByText(/Connection lost/)).toBeTruthy();
});

const summary = (code: string): SessionSummary => ({ ...session({ code, name: `Class ${code}` }), playerCount: 3 });

test('lists sessions, and deleting one or all asks first', async () => {
  let sessions = [summary('AAAAAA'), summary('BBBBBB')];
  const calls = fakeApi({
    ...ME,
    'GET /api/host/sessions': () => ({ body: sessions }),
    'DELETE /api/host/sessions/AAAAAA': () => {
      sessions = sessions.slice(1);
      return { status: 204, body: null };
    },
    'DELETE /api/host/sessions': () => {
      sessions = [];
      return { status: 204, body: null };
    },
  });
  show('/host');
  await screen.findByText('Class AAAAAA');
  click('Delete Class AAAAAA');
  expect(calls.some((c) => c.route.startsWith('DELETE'))).toBe(false);
  click('Delete');
  await waitFor(() => expect(screen.queryByText('Class AAAAAA')).toBeNull());
  click('Clear All');
  click('Delete All');
  expect(await screen.findByText('No sessions yet')).toBeTruthy();
});
