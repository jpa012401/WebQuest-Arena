// @vitest-environment jsdom
import { cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, test, vi } from 'vitest';
import { playerToken } from '../lib/playerToken.ts';
import { fakeApi, renderAt } from '../testing.tsx';
import { JoinPage } from './JoinPage.tsx';

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
});

const ROOM = { code: 'ABCDEF', name: 'Class 1', status: 'waiting', realms: [1, 2] };
const joined = { playerId: 'p', token: 'new-token', code: 'ABCDEF', replacedPlayerId: null };
const refuse = (status: number, code: string, message: string) => () => ({ status, body: { error: { code, message } } });
const button = (name: string | RegExp) => screen.getByRole('button', { name });

test('joining goes from code to nickname to avatar', async () => {
  const user = userEvent.setup();
  const calls = fakeApi({ 'GET /api/rooms/ABCDEF': () => ({ body: ROOM }), 'POST /api/join': () => ({ status: 201, body: joined }) });
  renderAt('/', <JoinPage />);
  await user.type(screen.getByLabelText(/room code/i), 'abc-def{Enter}');
  expect(await screen.findByText('Class 1')).toBeTruthy();
  expect(screen.getByText('HTML5 Basics')).toBeTruthy();
  await user.type(screen.getByLabelText(/your name/i), ' Ann {Enter}');
  await user.click(screen.getByRole('radio', { name: 'Robot' }));
  await user.click(button('JOIN QUEST!'));
  expect(await screen.findByText('went to /lobby')).toBeTruthy();
  expect(calls.pop()?.body).toEqual({ code: 'ABCDEF', nickname: 'Ann', avatar: '🤖' });
  expect(playerToken.get()).toEqual({ token: 'new-token', nickname: 'Ann', code: 'ABCDEF' });
});

test('a wrong code shows why and keeps what was typed', async () => {
  const user = userEvent.setup();
  fakeApi({ 'GET /api/rooms/NOPE22': refuse(404, 'NOT_FOUND', 'No session has that room code.') });
  renderAt('/', <JoinPage />);
  const input = screen.getByLabelText<HTMLInputElement>(/room code/i);
  await user.type(input, 'NOP{Enter}');
  expect(screen.getByRole('alert').textContent).toBe('Room code must be 6 characters');
  await user.type(input, 'E22{Enter}');
  expect(await screen.findByText('No session has that room code.')).toBeTruthy();
  expect(input.value).toBe('NOPE22');
});

test('an ended session cannot be joined', async () => {
  const user = userEvent.setup();
  fakeApi({ 'GET /api/rooms/ABCDEF': () => ({ body: { ...ROOM, status: 'completed' } }) });
  renderAt('/', <JoinPage />);
  await user.type(screen.getByLabelText(/room code/i), 'ABCDEF{Enter}');
  expect(await screen.findByText('This quest has already ended')).toBeTruthy();
});

test('a taken nickname goes back to the nickname step', async () => {
  const user = userEvent.setup();
  fakeApi({
    'GET /api/rooms/ABCDEF': () => ({ body: ROOM }),
    'POST /api/join': refuse(409, 'NICKNAME_TAKEN', 'Someone in this room already has that nickname.'),
  });
  renderAt('/', <JoinPage />);
  await user.type(screen.getByLabelText(/room code/i), 'ABCDEF{Enter}');
  await user.type(await screen.findByLabelText(/your name/i), 'Ann{Enter}');
  await user.click(button('JOIN QUEST!'));
  expect(await screen.findByText(/already has that nickname/)).toBeTruthy();
  expect(screen.getByLabelText<HTMLInputElement>(/your name/i).value).toBe('Ann');
});

test('a returning student can continue', async () => {
  playerToken.set({ token: 'old', nickname: 'Ann', code: 'ABCDEF' });
  renderAt('/', <JoinPage />);
  await userEvent.click(button('Continue as Ann'));
  expect(screen.getByText('went to /lobby')).toBeTruthy();
});

test('starting over warns first, then replaces the old player', async () => {
  const user = userEvent.setup();
  playerToken.set({ token: 'old', nickname: 'Ann', code: 'ABCDEF' });
  const calls = fakeApi({ 'GET /api/rooms/ABCDEF': () => ({ body: ROOM }), 'POST /api/join': () => ({ status: 201, body: joined }) });
  renderAt('/', <JoinPage />);
  await user.click(button('Join as a new player'));
  expect(screen.getByRole('dialog').textContent).toContain("can't be continued");
  await user.click(button('Cancel'));
  expect(button('Continue as Ann')).toBeTruthy();
  await user.click(button('Join as a new player'));
  await user.click(button('Start over'));
  expect(playerToken.get()?.token).toBe('old');
  await user.type(screen.getByLabelText(/room code/i), 'ABCDEF{Enter}');
  await user.type(await screen.findByLabelText(/your name/i), 'Bob{Enter}');
  await user.click(button('JOIN QUEST!'));
  await screen.findByText('went to /lobby');
  expect(calls.pop()?.body).toMatchObject({ nickname: 'Bob', replaceToken: 'old' });
});
