import type { AddressInfo } from 'node:net';
import { afterEach, expect, test } from 'vitest';
import { createApp } from '../../src/server/app.ts';
import { createHostAuth } from '../../src/server/http/hostAuth.ts';
import { makeGame, question, settings } from './helpers.ts';

const closers: (() => void)[] = [];
afterEach(() => {
  for (const close of closers.splice(0)) close();
});

/** Ann: right, wrong, partial, skipped. The formula player: wrong, timed out, then one still open. */
async function played() {
  const blanks = question({ type: 'multiblanks', options: null, correct_answer: 'a,b', partial_credit: true, realm: 2 });
  const { db, game, clock } = makeGame({
    questions: [question({ question: 'First' }), question({ question: 'Second' }), blanks, question({ realm: 2, difficulty: 2 })],
  });
  const { code } = game.createSession({ name: 'Class', settings: settings() });
  const ann = game.join({ code, nickname: 'Ann', avatar: 'x' }).playerId;
  const evil = game.join({ code, nickname: '=HYPERLINK("x")', avatar: 'x' }).playerId;
  game.changeStatus(code, 'start');
  const play = (id: string, given: string, ms: number) => {
    const q = game.openNext(id).question!;
    clock.advance(ms);
    if (given === 'SKIP') game.usePowerup(id, q.id, 'skip');
    else game.submit(id, q.id, given);
  };
  play(ann, 'right', 2000);
  play(ann, 'wrong1', 4000);
  play(ann, 'a,x', 6000);
  play(ann, 'SKIP', 8000);
  play(evil, 'WRONG1', 4000);
  play(evil, 'right', 60_000);
  game.openNext(evil);
  clock.advance(1000);

  const hostAuth = createHostAuth(db, { now: clock.now });
  const notify = { playerJoined: () => {}, playerReplaced: () => {}, sessionDeleted: () => {} };
  const server = createApp({ db, game, hostAuth, clientDir: '.', addresses: [], notify }).listen(0, '127.0.0.1');
  closers.push(() => server.close());
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/analytics`;
  const raw = (path: string, cookie = hostAuth.cookieValue) => fetch(base + path, { headers: { cookie } });
  const get = async (path: string) => (await raw(path)).json() as Promise<unknown>;
  return { db, game, code, ann, evil, raw, get };
}

test('every analytics route needs the host PIN', async () => {
  const { code, ann, raw } = await played();
  const paths = ['', '/questions', '/players', '/common-errors', '/export'].map((p) => `/sessions/${code}${p}`);
  for (const path of [...paths, `/players/${ann}`]) {
    expect((await raw(path, '')).status).toBe(401);
    const reply = await raw(path);
    expect(reply.status).toBe(200);
    expect(await reply.text()).not.toContain('token');
  }
  expect((await raw('/sessions/NOPE22')).status).toBe(404);
  expect((await raw('/sessions/NOPE22/questions')).status).toBe(404);
});

test('the overview counts finished questions only', async () => {
  const { code, get } = await played();
  expect(await get(`/sessions/${code}`)).toMatchObject({
    session: { code, name: 'Class', status: 'active' },
    stats: { totalPlayers: 2, finishedPlayers: 1, totalAnswers: 6, correctAnswers: 1, accuracyPct: 17, avgTimeMs: 9000 },
    realms: [
      { realm: 1, totalAnswers: 4, correctAnswers: 1, accuracyPct: 25, avgTimeMs: 10_000 },
      { realm: 2, totalAnswers: 2, correctAnswers: 0, accuracyPct: 0, avgTimeMs: 7000 },
    ],
    topPlayers: [{ nickname: 'Ann', rank: 1 }, { rank: 2 }],
  });
});

test('questions come hardest first', async () => {
  const { code, get } = await played();
  const list = (await get(`/sessions/${code}/questions`)) as { question: string; accuracyPct: number }[];
  expect(list).toHaveLength(4);
  expect(list.map((q) => q.accuracyPct)).toEqual([0, 0, 0, 50]);
  expect(list[3]).toMatchObject({ question: 'First', realm: 1, type: 'mcq', attempts: 2, correct: 1, avgTimeMs: 3000 });
});

test('players show their accuracy, average time and badges', async () => {
  const { code, ann, get } = await played();
  expect(await get(`/sessions/${code}/players`)).toMatchObject([
    { id: ann, rank: 1, status: 'finished', answered: 4, correct: 1, accuracyPct: 25, avgTimeMs: 5000, badges: expect.arrayContaining([expect.objectContaining({ id: 'first_blood' })]) },
    { answered: 2, correct: 0, accuracyPct: 0, avgTimeMs: 17_000 },
  ]);
});

test('common errors group the same mistake and survive a deleted question', async () => {
  const { db, code, get } = await played();
  const before = (await get(`/sessions/${code}/common-errors`)) as { given: string; count: number }[];
  expect(before[0]).toMatchObject({ question: 'Second', given: 'No answer', count: 1 });
  expect(before.map((e) => e.given.toLowerCase()).sort()).toEqual(['a,x', 'no answer', 'skipped', 'wrong1', 'wrong1']);
  expect(await get(`/sessions/${code}/common-errors?limit=2`)).toHaveLength(2);
  db.exec('DELETE FROM questions');
  expect(await get(`/sessions/${code}/common-errors`)).toEqual(before);
});

test('the same mistake by two students counts twice and comes first', async () => {
  const { game, code, get } = await played();
  const { playerId } = game.join({ code, nickname: 'Cat', avatar: 'x' });
  game.submit(playerId, game.openNext(playerId).question!.id, 'wrong1');
  expect(((await get(`/sessions/${code}/common-errors`)) as unknown[])[0]).toMatchObject({ question: 'First', count: 2 });
});

test('exports are complete, and safe to open in a spreadsheet', async () => {
  const { code, get, raw } = await played();
  const file = (await get(`/sessions/${code}/export?format=json`)) as Record<string, unknown[]>;
  expect(file).toMatchObject({ session: { code }, stats: { totalPlayers: 2 }, realms: expect.any(Array) });
  expect(file.players).toHaveLength(2);
  expect(file.answers).toHaveLength(6);
  const csv = await raw(`/sessions/${code}/export?format=csv`);
  expect(csv.headers.get('content-disposition')).toContain(`session-${code}-results.csv`);
  const lines = (await csv.text()).split('\r\n');
  expect(lines[0].replaceAll('"', '')).toBe(
    'Rank,Nickname,Status,Total XP,Correct Answers,Total Answers,Accuracy %,Current Realm',
  );
  expect(lines[2]).toMatch(/^2,"'=HYPERLINK\(""x""\)","playing",50,0,2,0,2$/);
});

test('a single player is the same review the student sees', async () => {
  const { game, ann, get, raw } = await played();
  expect(await get(`/players/${ann}`)).toEqual(game.review(ann));
  expect((await raw('/players/nobody')).status).toBe(404);
});
