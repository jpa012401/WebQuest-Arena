import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { connect as connectTcp, type AddressInfo } from 'node:net';
import { fileURLToPath } from 'node:url';
import { io, type ManagerOptions, type Socket, type SocketOptions } from 'socket.io-client';
import { afterEach, expect, test, vi } from 'vitest';
import { createApp } from '../../src/server/app.ts';
import { createHostAuth } from '../../src/server/http/hostAuth.ts';
import { lanAddresses } from '../../src/server/lanAddresses.ts';
import { createSockets } from '../../src/server/sockets/sockets.ts';
import type { ClientEvents, Replies, Reply, RequestName, ServerEvents } from '../../src/shared/contracts/events.ts';
import type { HostView, JoinResult, PlayState, SessionSettings } from '../../src/shared/contracts/game.ts';
import type { NewQuestion } from '../../src/shared/contracts/question.ts';
import { makeGame, question, settings } from './helpers.ts';

type Client = Socket<ServerEvents, ClientEvents>;
type Options = Partial<ManagerOptions & SocketOptions>;

const closers: (() => unknown)[] = [];
afterEach(async () => {
  for (const close of closers.splice(0).reverse()) await close();
});

const QUESTIONS = [question(), question(), question({ realm: 2 })];

async function serve(opts: { questions?: NewQuestion[]; path?: string; now?: number } = { questions: QUESTIONS }) {
  const made = makeGame(opts);
  const { db, game, clock } = made;
  const hostAuth = createHostAuth(db, { now: clock.now });
  const sockets = createSockets({ game, hostAuth });
  const server = createServer(createApp({ db, game, hostAuth, clientDir: '.', addresses: [], notify: sockets.notify }));
  sockets.attach(server);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  let open = true;
  const stop = async () => {
    if (!open) return;
    open = false;
    await sockets.close();
    db.close();
  };
  closers.push(stop);

  /** Records everything the server sends, in order. */
  const connect = async (auth: object, options: Options = {}) => {
    const socket: Client = io(base, { auth, forceNew: true, reconnection: false, ...options });
    closers.push(() => socket.disconnect());
    const seen: [string, unknown][] = [];
    socket.onAny((event: string, data: unknown) => seen.push([event, data]));
    let closed = false;
    socket.on('disconnect', () => (closed = true));
    await new Promise<void>((resolve, reject) => {
      socket.once('connect', resolve);
      socket.once('connect_error', reject);
    });
    const raw = async (event: string, ...args: unknown[]) =>
      (await (socket as Socket).timeout(2000).emitWithAck(event, ...args)) as Reply<unknown>;
    const ask = async <E extends RequestName>(event: E, payload: object = {}): Promise<Replies[E]> => {
      const reply = await raw(event, payload);
      if (!reply.ok) throw new Error(reply.error.code);
      return reply.data as Replies[E];
    };
    const names = () => seen.map(([event]) => event);
    const last = (event: string) => seen.filter(([name]) => name === event).at(-1)?.[1];
    return { socket, seen, names, last, raw, ask, isClosed: () => closed };
  };
  const host = (options: Options = {}) =>
    connect({ host: true }, { extraHeaders: { cookie: hostAuth.cookieValue }, ...options });
  const post = async (path: string, body: object) => {
    const headers = { 'content-type': 'application/json', cookie: hostAuth.cookieValue };
    return (await (await fetch(base + path, { method: 'POST', headers, body: JSON.stringify(body) })).json()) as unknown;
  };
  const remove = (path: string) => fetch(base + path, { method: 'DELETE', headers: { cookie: hostAuth.cookieValue } });
  const room = (over: Partial<SessionSettings> = {}) =>
    game.createSession({ name: 'Class', settings: settings(over) }).code;
  const join = async (code: string, nickname: string, more: object = {}) =>
    (await post('/api/join', { code, nickname, avatar: 'x', ...more })) as JoinResult;
  return { ...made, connect, host, room, join, remove, stop };
}

type Player = Awaited<ReturnType<Awaited<ReturnType<typeof serve>>['connect']>>;

async function playToEnd(player: Player, given = 'right') {
  for (;;) {
    const { question: q } = await player.ask('play:next');
    const result = await player.ask('play:answer', { questionId: q!.id, answer: given });
    if (result.questComplete) return result.questComplete;
  }
}

test.each([['websocket'], ['polling']])('a host and two students play a whole game over %s', async (transport) => {
  const s = await serve();
  const options = { transports: [transport] };
  const code = s.room();
  const host = await s.host(options);
  const view = await host.ask('host:watch', { code: code.toLowerCase() });
  expect(view).toMatchObject({ session: { code, status: 'waiting' }, players: [] });
  const ann = await s.connect({ token: (await s.join(code, 'Ann')).token }, options);
  const bob = await s.connect({ token: (await s.join(code, 'Bob')).token }, options);
  await vi.waitFor(() => expect(ann.last('room:players')).toMatchObject({ players: [{ nickname: 'Ann' }, { nickname: 'Bob' }] }));

  await host.ask('host:action', { code, action: 'start' });
  await vi.waitFor(() => expect(bob.last('session:status')).toEqual({ status: 'active' }));
  expect((await playToEnd(ann)).totalXp).toBeGreaterThan(100);
  await playToEnd(bob, 'wrong1');
  await vi.waitFor(() => {
    const now = host.last('host:view') as HostView;
    expect(now.players).toMatchObject([
      { nickname: 'Ann', status: 'finished', correct: 3, connected: true },
      { nickname: 'Bob', status: 'finished', correct: 0, connected: true },
    ]);
    expect(bob.last('leaderboard')).toMatchObject({ entries: [{ nickname: 'Ann', rank: 1 }, { nickname: 'Bob', rank: 2 }] });
  });
  await host.ask('host:action', { code, action: 'end' });
  await vi.waitFor(() => expect(ann.last('session:status')).toEqual({ status: 'completed' }));
});

test('only the PIN holder can connect as host, and students cannot act as one', async () => {
  const s = await serve();
  const code = s.room();
  await expect(s.connect({ host: true })).rejects.toMatchObject({ data: { code: 'HOST_ONLY' } });
  await expect(s.connect({})).rejects.toMatchObject({ data: { code: 'INVALID_TOKEN' } });
  await expect(s.connect({ token: { $ne: 1 } })).rejects.toMatchObject({ data: { code: 'INVALID_TOKEN' } });
  const ann = await s.connect({ token: (await s.join(code, 'Ann')).token });
  expect(await ann.raw('host:action', { code, action: 'start' })).toMatchObject({ ok: false, error: { code: 'NOT_ALLOWED' } });
  expect(await ann.raw('host:watch', { code })).toMatchObject({ ok: false, error: { code: 'NOT_ALLOWED' } });
  const host = await s.host();
  expect(await host.raw('play:state', {})).toMatchObject({ ok: false, error: { code: 'NOT_ALLOWED' } });
  expect(s.game.publicRoom(code).status).toBe('waiting');
});

test('a second tab takes over and the host never sees the student drop', async () => {
  const s = await serve();
  const code = s.room();
  const { token } = await s.join(code, 'Ann');
  const first = await s.connect({ token });
  const host = await s.host();
  await host.ask('host:watch', { code });
  const second = await s.connect({ token });
  await vi.waitFor(() => expect(first.isClosed()).toBe(true));
  expect(first.names().at(-1)).toBe('tab:superseded');
  expect((await second.ask('play:state')).player.nickname).toBe('Ann');
  await new Promise((resolve) => setTimeout(resolve, 700));
  const views = host.seen.filter(([event]) => event === 'host:view').map(([, view]) => view as HostView);
  expect(views.every((view) => view.players[0].connected)).toBe(true);
  second.socket.disconnect();
  await vi.waitFor(() => expect((host.last('host:view') as HostView).players[0].connected).toBe(false), 2000);
});

test("with the leaderboard off, a student never receives anyone else's XP", async () => {
  const s = await serve();
  const code = s.room({ showLeaderboard: false });
  const ann = await s.connect({ token: (await s.join(code, 'Ann')).token });
  const bob = await s.connect({ token: (await s.join(code, 'Bob')).token });
  s.game.changeStatus(code, 'start');
  await playToEnd(ann);
  await new Promise((resolve) => setTimeout(resolve, 700));
  expect(new Set(bob.names())).toEqual(new Set(['room:players']));
  expect(JSON.stringify(bob.seen)).not.toContain('xp');
});

test('a kicked student is told, and their token stops working', async () => {
  const s = await serve();
  const code = s.room();
  const { token, playerId } = await s.join(code, 'Ann');
  const ann = await s.connect({ token });
  const bob = await s.connect({ token: (await s.join(code, 'Bob')).token });
  const host = await s.host();
  await host.ask('host:kick', { code, playerId });
  await vi.waitFor(() => expect(ann.isClosed()).toBe(true));
  expect(ann.names().at(-1)).toBe('player:removed');
  await vi.waitFor(() => expect(bob.last('room:players')).toMatchObject({ players: [{ nickname: 'Bob' }] }));
  await expect(s.connect({ token })).rejects.toMatchObject({ data: { code: 'INVALID_TOKEN' } });
});

test('leaving the lobby updates everyone else', async () => {
  const s = await serve();
  const code = s.room();
  const ann = await s.connect({ token: (await s.join(code, 'Ann')).token });
  const bob = await s.connect({ token: (await s.join(code, 'Bob')).token });
  await ann.ask('player:leave');
  await vi.waitFor(() => expect(bob.last('room:players')).toMatchObject({ players: [{ nickname: 'Bob' }] }));
});

test('a late connection gets the current players, leaderboard and race', async () => {
  const s = await serve();
  const code = s.room();
  await s.join(code, 'Ann');
  s.game.changeStatus(code, 'start');
  const late = await s.connect({ token: (await s.join(code, 'Late')).token });
  await vi.waitFor(() => expect(late.names()).toEqual(expect.arrayContaining(['room:players', 'leaderboard', 'race'])));
  await vi.waitFor(() => expect(late.last('race')).toMatchObject({ entries: [{ nickname: 'Ann' }, { nickname: 'Late' }] }));
  expect((await late.ask('play:state')).phase).toBe('ready');
});

test('starting over as a new player tells the tab of the old one', async () => {
  const s = await serve();
  const code = s.room();
  const { token } = await s.join(code, 'Ann');
  const old = await s.connect({ token });
  const other = s.room();
  const bob = await s.connect({ token: (await s.join(code, 'Bob')).token });
  await s.join(other, 'Ann 2', { replaceToken: token });
  await vi.waitFor(() => expect(old.isClosed()).toBe(true));
  expect(old.names().at(-1)).toBe('player:replaced');
  await vi.waitFor(() => expect(bob.last('room:players')).toMatchObject({ players: [{ nickname: 'Bob' }] }));
});

test('deleting sessions sends their students away', async () => {
  const s = await serve();
  const codes = [s.room(), s.room(), s.room()];
  const students: Player[] = [];
  for (const code of codes) students.push(await s.connect({ token: (await s.join(code, 'Ann')).token }));
  await s.remove(`/api/host/sessions/${codes[0]}`);
  await vi.waitFor(() => expect(students[0].isClosed()).toBe(true));
  expect(students[1].isClosed()).toBe(false);
  await s.remove('/api/host/sessions');
  await vi.waitFor(() => expect(students.every((p) => p.isClosed())).toBe(true));
  for (const student of students) expect(student.names().at(-1)).toBe('player:removed');
});

test('broken messages get an error and the server carries on', async () => {
  const s = await serve();
  const code = s.room();
  const ann = await s.connect({ token: (await s.join(code, 'Ann')).token });
  for (const payload of [null, 'text', [], {}, { questionId: 'x', answer: 1 }, { questionId: 1, answer: {} }]) {
    expect(await ann.raw('play:answer', payload)).toMatchObject({ ok: false, error: { code: 'INVALID_INPUT' } });
  }
  const untyped = ann.socket as Socket;
  untyped.emit('play:answer');
  untyped.emit('play:state', {}, 'not a function');
  expect((await ann.ask('play:state')).phase).toBe('lobby');
});

test('no answer is sent before the student has answered', async () => {
  const secret = question({ type: 'code', options: null, correct_answer: 'SECRET-ANSWER', hint: 'SECRET-HINT' });
  const s = await serve({ questions: [secret, secret] });
  const code = s.room();
  const ann = await s.connect({ token: (await s.join(code, 'Ann')).token });
  s.game.changeStatus(code, 'start');
  const sent: unknown[] = [];
  sent.push(await ann.ask('play:state'));
  const opened: PlayState = await ann.ask('play:next');
  sent.push(opened, await ann.ask('play:state'), ann.seen);
  expect(JSON.stringify(sent)).not.toContain('SECRET');
  const result = await ann.ask('play:answer', { questionId: opened.question!.id, answer: 'no' });
  expect(result.correctAnswer).toBe('SECRET-ANSWER');
  expect(JSON.stringify(await ann.ask('play:next'))).not.toContain('SECRET');
});

test('after a server restart the room is paused and play goes on', async () => {
  const before = await serve();
  const code = before.room();
  const { token } = await before.join(code, 'Ann');
  before.game.changeStatus(code, 'start');
  const ann = await before.connect({ token });
  const { question: q } = await ann.ask('play:next');
  await before.stop();

  const after = await serve({ path: before.path, now: before.clock.now() + 60_000 });
  after.game.recoverAfterRestart();
  const again = await after.connect({ token });
  expect(await again.ask('play:state')).toMatchObject({ paused: true, question: null });
  const host = await after.host();
  await host.ask('host:action', { code, action: 'resume' });
  await vi.waitFor(() => expect(again.last('session:status')).toEqual({ status: 'active' }));
  expect((await again.ask('play:state')).question?.id).toBe(q!.id);
  await playToEnd(again);
});

test('lists every address students can use', () => {
  const ip = (address: string, more = {}) =>
    ({ address, family: 'IPv4', internal: false, netmask: '', mac: '', cidr: null, ...more }) as never;
  expect(
    lanAddresses({ lo: [ip('127.0.0.1', { internal: true })], en0: [ip('192.168.1.5'), ip('fe80::1', { family: 'IPv6' })], en1: [ip('10.0.0.2')], none: undefined }),
  ).toEqual(['192.168.1.5', '10.0.0.2']);
});

test('a busy port stops the server with one clear line', async () => {
  const blocker = createServer();
  await new Promise<void>((resolve) => blocker.listen(0, resolve));
  closers.push(() => blocker.close());
  const { port } = blocker.address() as AddressInfo;
  const { path, db } = makeGame();
  db.close();
  const child = spawn(process.execPath, [fileURLToPath(new URL('../../src/server/index.ts', import.meta.url))], {
    env: { ...process.env, PORT: String(port), DB_PATH: path },
  });
  let output = '';
  child.stderr.on('data', (chunk) => (output += String(chunk)));
  const exitCode = await new Promise((resolve) => child.on('exit', resolve));
  expect(exitCode).toBe(1);
  expect(output.trim().split('\n')).toEqual([expect.stringContaining(`Port ${port} is already in use`)]);
});

test('stopping does not wait for a phone that has gone quiet', async () => {
  const probe = createServer();
  await new Promise<void>((resolve) => probe.listen(0, resolve));
  const { port } = probe.address() as AddressInfo;
  await new Promise((resolve) => probe.close(resolve));
  const { path, db } = makeGame();
  db.close();
  const child = spawn(process.execPath, [fileURLToPath(new URL('../../src/server/index.ts', import.meta.url))], {
    env: { ...process.env, PORT: String(port), DB_PATH: path },
  });
  closers.push(() => child.kill('SIGKILL'));
  await new Promise((resolve) => child.stdout.once('data', resolve));
  const quiet = connectTcp(port);
  quiet.on('error', () => {});
  closers.push(() => quiet.destroy());
  await new Promise((resolve) => quiet.once('connect', resolve));
  child.kill('SIGINT');
  expect(await new Promise((resolve) => child.once('exit', resolve))).toBe(0);
}, 5000);
