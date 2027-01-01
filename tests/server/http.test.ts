import { mkdtempSync, writeFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, test } from 'vitest';
import { createApp } from '../../src/server/app.ts';
import { openDb } from '../../src/server/db/open.ts';
import { createHostAuth } from '../../src/server/http/hostAuth.ts';
import type { NewQuestion, Question } from '../../src/shared/contracts/question.ts';
import { makeGame, question, settings } from './helpers.ts';

const closers: (() => void)[] = [];
afterEach(() => {
  for (const close of closers.splice(0)) close();
});

async function serve(questions?: NewQuestion[], publicUrl?: string) {
  const made = makeGame({ questions });
  const { db, game, clock } = made;
  const hostAuth = createHostAuth(db, { now: clock.now });
  const clientDir = mkdtempSync(join(tmpdir(), 'webquest-client-'));
  writeFileSync(join(clientDir, 'index.html'), '<title>client page</title>');
  const calls: unknown[][] = [];
  const app = createApp({
    db,
    game,
    hostAuth,
    clientDir,
    addresses: ['http://192.168.1.5:3000'],
    publicUrl,
    notify: {
      playerJoined: (code) => calls.push(['joined', code]),
      playerReplaced: (id) => calls.push(['replaced', id]),
      sessionDeleted: (code, ids) => calls.push(['deleted', code, ids]),
    },
  });
  const server = app.listen(0, '127.0.0.1');
  closers.push(() => server.close());
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  const request = async (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => {
    const response = await fetch(base + path, {
      method,
      headers: { ...(body === undefined ? {} : { 'content-type': 'application/json' }), ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    const isJson = response.headers.get('content-type')?.includes('json');
    return { status: response.status, headers: response.headers, text, body: isJson ? JSON.parse(text) : null };
  };
  const cookie = { cookie: hostAuth.cookieValue };
  const asHost = (method: string, path: string, body?: unknown) => request(method, path, body, cookie);
  return { ...made, hostAuth, request, asHost, calls };
}

const HOST_ROUTES = [
  ['GET', '/api/host/sessions'],
  ['POST', '/api/host/sessions'],
  ['DELETE', '/api/host/sessions'],
  ['GET', '/api/host/sessions/ABCDEF'],
  ['DELETE', '/api/host/sessions/ABCDEF'],
  ['GET', '/api/questions'],
  ['POST', '/api/questions'],
  ['GET', '/api/questions/1'],
  ['PUT', '/api/questions/1'],
  ['DELETE', '/api/questions/1'],
  ['POST', '/api/questions/import'],
  ['GET', '/api/questions/export?format=json'],
];

test.each(HOST_ROUTES)('%s %s needs the host PIN', async (method, path) => {
  const { request } = await serve();
  const reply = await request(method, path, method === 'POST' || method === 'PUT' ? {} : undefined);
  expect(reply).toMatchObject({ status: 401, body: { error: { code: 'HOST_ONLY' } } });
  expect((await request(method, path, undefined, { cookie: 'webquest_host=guess' })).status).toBe(401);
});

test('the PIN has six digits, survives a restart, and can be set by the maintainer', () => {
  const { db, path } = makeGame();
  const first = createHostAuth(db, { now: Date.now });
  expect(first.pin).toMatch(/^\d{6}$/);
  db.close();
  const again = createHostAuth(openDb(path), { now: Date.now });
  expect(again.pin).toBe(first.pin);
  expect(again.isHost(first.cookieValue)).toBe(true);
  // `HOST_PIN= npm start` must not open the host pages to an empty PIN.
  expect(createHostAuth(openDb(path), { pin: '', now: Date.now }).pin).toBe(first.pin);
  const changed = createHostAuth(openDb(path), { pin: 'my-pin', now: Date.now });
  expect(changed.pin).toBe('my-pin');
  expect(changed.isHost(first.cookieValue)).toBe(false);
});

test('logging in sets a cookie that scripts and other sites cannot use', async () => {
  const { request, hostAuth } = await serve();
  expect(await request('POST', '/api/host/login', { pin: '1' })).toMatchObject({
    status: 401,
    body: { error: { code: 'WRONG_PIN' } },
  });
  expect((await request('GET', '/api/host/me')).body).toEqual({ isHost: false });
  const reply = await request('POST', '/api/host/login', { pin: hostAuth.pin });
  const cookie = reply.headers.get('set-cookie')!;
  expect(reply.status).toBe(200);
  expect(cookie).toMatch(/HttpOnly/);
  expect(cookie).toMatch(/SameSite=Strict/);
  const me = await request('GET', '/api/host/me', undefined, { cookie: `other=1; ${cookie.split(';')[0]}` });
  expect(me.body).toEqual({ isHost: true, addresses: ['http://192.168.1.5:3000'] });
  expect((await request('POST', '/api/host/logout')).headers.get('set-cookie')).toMatch(/^webquest_host=;/);
});

test('five wrong PINs lock that device for a minute', () => {
  const { db, clock } = makeGame();
  const auth = createHostAuth(db, { now: clock.now });
  for (let i = 0; i < 5; i++) expect(auth.login('a', 'nope')).toBe('wrong');
  expect(auth.login('a', auth.pin)).toBe('locked');
  expect(auth.login('b', auth.pin)).toBe('ok');
  clock.advance(60_000);
  expect(auth.login('a', 'nope')).toBe('wrong');
  expect(auth.login('a', auth.pin)).toBe('ok');
});

test('a locked device gets 429', async () => {
  const { request, hostAuth } = await serve();
  for (let i = 0; i < 5; i++) await request('POST', '/api/host/login', { pin: 'nope' });
  expect(await request('POST', '/api/host/login', { pin: hostAuth.pin })).toMatchObject({
    status: 429,
    body: { error: { code: 'LOCKED' } },
  });
});

test('behind the tunnel, wrong PINs lock only the visitor who typed them', async () => {
  const { request, hostAuth } = await serve(undefined, 'https://quiz.example.com');
  const login = (ip: string, pin: string) => request('POST', '/api/host/login', { pin }, { 'cf-connecting-ip': ip });
  for (let i = 0; i < 5; i++) await login('203.0.113.1', 'nope');
  expect((await login('203.0.113.1', hostAuth.pin)).status).toBe(429);
  expect((await login('203.0.113.2', hostAuth.pin)).status).toBe(200);
});

test('on the classroom Wi-Fi, a made-up visitor address does not get around the lock', async () => {
  const { request, hostAuth } = await serve();
  const login = (ip: string, pin: string) => request('POST', '/api/host/login', { pin }, { 'cf-connecting-ip': ip });
  for (let i = 0; i < 5; i++) await login(`203.0.113.${i}`, 'nope');
  expect((await login('203.0.113.9', hostAuth.pin)).status).toBe(429);
});

test('a public server shows its public address and sends the host cookie over HTTPS only', async () => {
  const open = await serve(undefined, 'https://quiz.example.com');
  const reply = await open.request('POST', '/api/host/login', { pin: open.hostAuth.pin });
  expect(reply.headers.get('set-cookie')).toMatch(/; Secure/);
  expect(reply.body).toEqual({ isHost: true, addresses: ['https://quiz.example.com'] });
  expect((await open.asHost('GET', '/api/host/me')).body).toEqual(reply.body);
  // Safari 15 doesn't count wss: as 'self'.
  expect(reply.headers.get('content-security-policy')).toContain('wss:');

  // The classroom laptop has no HTTPS, so a Secure cookie would never come back.
  const lan = await serve();
  const local = await lan.request('POST', '/api/host/login', { pin: lan.hostAuth.pin });
  expect(local.headers.get('set-cookie')).not.toMatch(/Secure/);
});

test('a host creates, lists, views and deletes sessions', async () => {
  const { asHost, request, calls } = await serve();
  const created = await asHost('POST', '/api/host/sessions', { name: ' Class ', settings: settings({ enabledRealms: [2, 1, 2] }) });
  expect(created).toMatchObject({ status: 201, body: { name: 'Class', settings: { enabledRealms: [1, 2] } } });
  const { code } = created.body as { code: string };
  expect((await request('GET', `/api/rooms/${code}`)).body).toEqual({ code, name: 'Class', status: 'waiting', realms: [1, 2] });
  const joined = await request('POST', '/api/join', { code, nickname: 'Ann', avatar: '🧙' });
  const { playerId } = joined.body as { playerId: string };
  expect((await asHost('GET', '/api/host/sessions')).body).toMatchObject([{ code, playerCount: 1 }]);
  expect((await asHost('GET', `/api/host/sessions/${code}`)).body).toMatchObject({ players: [{ nickname: 'Ann' }] });
  expect((await asHost('DELETE', `/api/host/sessions/${code}`)).status).toBe(204);
  expect((await asHost('DELETE', `/api/host/sessions/${code}`)).status).toBe(404);
  await asHost('POST', '/api/host/sessions', { name: 'B', settings: settings() });
  expect((await asHost('DELETE', '/api/host/sessions')).status).toBe(204);
  expect(calls).toEqual([['joined', code], ['deleted', code, [playerId]], ['deleted', expect.any(String), []]]);
});

test('bad session settings are refused with a readable message', async () => {
  const { asHost } = await serve();
  const bad = await asHost('POST', '/api/host/sessions', { name: 'A', settings: settings({ enabledRealms: [] }) });
  expect(bad).toMatchObject({ status: 400, body: { error: { code: 'INVALID_INPUT', message: 'Choose at least one realm.' } } });
});

test('joining, joining again and starting over', async () => {
  const { game, request, calls } = await serve();
  const { code } = game.createSession({ name: 'A', settings: settings() });
  const join = (body: object) => request('POST', '/api/join', { code, avatar: 'x', ...body });
  const ann = await join({ nickname: 'Ann' });
  expect(ann.status).toBe(201);
  expect((await join({ nickname: 'ann' })).status).toBe(409);
  expect((await join({})).status).toBe(400);
  expect((await join({ nickname: 'Bob', avatar: 'x'.repeat(200) })).status).toBe(400);
  expect((await request('GET', '/api/rooms/NOPE22')).status).toBe(404);
  calls.length = 0;
  const { token, playerId } = ann.body as { token: string; playerId: string };
  await join({ nickname: 'Ann 2', replaceToken: token });
  expect(calls).toEqual([['replaced', playerId], ['joined', code]]);
});

test('a student can read only their own review', async () => {
  const { game, request } = await serve();
  const { code } = game.createSession({ name: 'A', settings: settings() });
  const ann = game.join({ code, nickname: 'Ann', avatar: 'x' });
  const bob = game.join({ code, nickname: 'Bob', avatar: 'x' });
  expect((await request('GET', '/api/player/review')).status).toBe(401);
  expect((await request('GET', '/api/player/review', undefined, { authorization: `Bearer ${bob.playerId}` })).status).toBe(401);
  const auth = { authorization: `Bearer ${ann.token}` };
  const reply = await request('GET', `/api/player/review?id=${bob.playerId}`, undefined, auth);
  expect(reply).toMatchObject({ status: 200, body: { player: { nickname: 'Ann' }, answers: [] } });
});

test('questions can be added, changed and deleted', async () => {
  const { asHost } = await serve([]);
  const created = await asHost('POST', '/api/questions', question());
  expect(created).toMatchObject({ status: 201, body: { question: question(), warnings: [] } });
  const { id } = (created.body as { question: Question }).question;
  const changed = await asHost('PUT', `/api/questions/${id}`, question({ xp_value: 50, hint: 'Think' }));
  expect(changed.body).toMatchObject({ question: { id, xp_value: 50, hint: 'Think' } });
  expect((await asHost('GET', `/api/questions/${id}`)).body).toMatchObject({ id, xp_value: 50 });
  expect((await asHost('POST', '/api/questions', question({ correct_answer: 'x' })))).toMatchObject({
    status: 400,
    body: { error: { message: 'correct_answer: must be one of the options' } },
  });
  expect((await asHost('DELETE', `/api/questions/${id}`)).status).toBe(204);
  for (const method of ['GET', 'DELETE']) expect((await asHost(method, `/api/questions/${id}`)).status).toBe(404);
  expect((await asHost('PUT', `/api/questions/${id}`, question())).status).toBe(404);
  expect((await asHost('GET', '/api/questions/abc')).status).toBe(400);
});

test('an exported file can be imported again with nothing lost', async () => {
  const from = await serve();
  const file = await from.asHost('GET', '/api/questions/export?format=json');
  expect(file.headers.get('content-disposition')).toContain('attachment');
  const to = await serve([]);
  const reply = await to.asHost('POST', '/api/questions/import', { questions: file.body });
  expect(reply.body).toMatchObject({ imported: 108, skipped: 0 });
  const bare = (list: unknown) => (list as Question[]).map((q) => ({ ...q, id: 0 }));
  expect(bare((await to.asHost('GET', '/api/questions')).body)).toEqual(bare(file.body));
});

test('an export can be one realm, and CSV', async () => {
  const { asHost } = await serve([question(), question({ realm: 2, question: '=evil "x"' })]);
  expect((await asHost('GET', '/api/questions/export?format=json&realm=2')).body).toHaveLength(1);
  const csv = await asHost('GET', '/api/questions/export?format=csv&realm=2');
  expect(csv.headers.get('content-type')).toContain('text/csv');
  expect(csv.text).toContain(`"'=evil ""x"""`);
  expect((await asHost('GET', '/api/questions/export?format=xml')).status).toBe(400);
});

test('importing is all or nothing unless bad questions may be skipped', async () => {
  const { asHost } = await serve([]);
  const questions = [question(), question({ correct_answer: 'x' })];
  const refused = await asHost('POST', '/api/questions/import', { questions });
  expect(refused).toMatchObject({
    status: 400,
    body: { error: { code: 'INVALID_INPUT' }, invalid: [{ index: 1, errors: ['correct_answer: must be one of the options'] }] },
  });
  expect((await asHost('GET', '/api/questions')).body).toEqual([]);
  const skipped = await asHost('POST', '/api/questions/import', { questions, skipInvalid: true });
  expect(skipped.body).toMatchObject({ imported: 1, skipped: 1, invalid: [{ index: 1 }] });
  const many = await asHost('POST', '/api/questions/import', { questions: Array.from({ length: 501 }, () => question()) });
  expect(many.status).toBe(400);
  const largest = Array.from({ length: 500 }, () => question({ explanation: 'x'.repeat(2000) }));
  expect((await asHost('POST', '/api/questions/import', { questions: largest })).body).toMatchObject({ imported: 500 });
});

test('page addresses give the client page, and unknown API addresses give an error', async () => {
  const { request } = await serve();
  for (const path of ['/', '/lobby', '/host/questions']) expect((await request('GET', path)).text).toContain('client page');
  const policy = (await request('GET', '/')).headers.get('content-security-policy');
  expect(policy).toContain("default-src 'self'");
  expect(policy).not.toMatch(/https?:/);
  expect(await request('GET', '/api/nope')).toMatchObject({ status: 404, body: { error: { code: 'NOT_FOUND' } } });
  const broken = await request('POST', '/api/join', undefined, { 'content-type': 'application/json' });
  expect(broken.status).toBe(400);
});
