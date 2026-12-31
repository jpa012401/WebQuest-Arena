import { expect, test } from 'vitest';
import { questionsRepo } from '../../src/server/db/questionsRepo.ts';
import { makeGame, question, settings, withCode } from './helpers.ts';

function room(opts: Parameters<typeof makeGame>[0] = {}) {
  const made = makeGame(opts);
  const { code } = made.game.createSession({ name: 'Class 1', settings: settings() });
  const join = (nickname: string, replaceToken?: string) =>
    made.game.join({ code, nickname, avatar: '🧙', replaceToken });
  return { ...made, code, join };
}

test('room codes use letters and digits that are hard to mix up', () => {
  const { game } = makeGame();
  const codes = Array.from({ length: 50 }, () => game.createSession({ name: 'A', settings: settings() }).code);
  for (const code of codes) expect(code).toMatch(/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/);
  expect(new Set(codes).size).toBe(50);
});

test('a room lookup shows only its code, name, status and realms, in any letter case', () => {
  const { game, code } = room();
  const expected = { code, name: 'Class 1', status: 'waiting', realms: [1, 2] };
  expect(game.publicRoom(code)).toEqual(expected);
  expect(game.publicRoom(` ${code.toLowerCase()} `)).toEqual(expected);
  expect(() => game.publicRoom('NOPE22')).toThrow(withCode('NOT_FOUND'));
});

test('joining gives a public ID and a secret token', () => {
  const { game, code, join } = room();
  const ann = join('  Ann  ');
  expect(ann).toMatchObject({ code, replacedPlayerId: null });
  expect(ann.token).toMatch(/^[\w-]{32}$/);
  expect(game.playerByToken(ann.token)).toMatchObject({ id: ann.playerId, nickname: 'Ann', code });
  expect(game.playerByToken(ann.playerId)).toBeNull();
  expect(game.lobbyPlayers(code)).toEqual([{ id: ann.playerId, nickname: 'Ann', avatar: '🧙' }]);
});

test('a nickname has 1 to 20 characters and is unique in its room', () => {
  const { game, join } = room();
  expect(() => join('   ')).toThrow(withCode('INVALID_INPUT'));
  expect(() => join('x'.repeat(21))).toThrow(withCode('INVALID_INPUT'));
  join('Niña');
  expect(() => join('NIÑA')).toThrow(withCode('NICKNAME_TAKEN'));
  const other = game.createSession({ name: 'B', settings: settings() });
  expect(game.join({ code: other.code, nickname: 'Niña', avatar: 'x' }).code).toBe(other.code);
});

test('joining works until the session ends', () => {
  const { game, code, join } = room();
  const early = join('Early');
  expect(game.playerByToken(early.token)?.status).toBe('waiting');
  game.changeStatus(code, 'start');
  expect(game.playerByToken(early.token)?.status).toBe('playing');
  expect(game.playerByToken(join('Late').token)?.status).toBe('playing');
  game.changeStatus(code, 'pause');
  expect(game.playerByToken(join('Later').token)?.status).toBe('playing');
  game.changeStatus(code, 'end');
  expect(() => join('Too late')).toThrow(withCode('SESSION_ENDED'));
});

test('starting over as a new player stops the old token but keeps the old results', () => {
  const { game, code, join } = room();
  const old = join('Ann');
  game.changeStatus(code, 'start');
  const fresh = join('Ann 2', old.token);
  expect(fresh.replacedPlayerId).toBe(old.playerId);
  expect(game.playerByToken(old.token)).toBeNull();
  expect(game.hostView(code).players.map((p) => p.nickname)).toEqual(['Ann', 'Ann 2']);
});

test('starting over before the game begins leaves no ghost, so the nickname can be reused', () => {
  const { game, code, join } = room();
  const old = join('Ann');
  const fresh = join('Ann', old.token);
  expect(fresh.replacedPlayerId).toBe(old.playerId);
  expect(game.lobbyPlayers(code).map((p) => p.id)).toEqual([fresh.playerId]);
});

test('a room holds 60 players, and a full one still lets a waiting player start over', () => {
  const { game, code, join } = room();
  const first = join('Player 1');
  for (let i = 2; i <= 60; i++) join(`Player ${i}`);
  expect(() => join('One too many')).toThrow(withCode('NOT_ALLOWED'));
  expect(game.playerByToken(first.token)).not.toBeNull();
  const again = join('Player 1 again', first.token);
  expect(() => join('One too many')).toThrow(withCode('NOT_ALLOWED'));
  game.kick(code, again.playerId);
  expect(join('Next in line').code).toBe(code);
});

test('a refused join leaves the old player working', () => {
  const { game, join } = room();
  const old = join('Ann');
  join('Bob');
  expect(() => join('Bob', old.token)).toThrow(withCode('NICKNAME_TAKEN'));
  expect(game.playerByToken(old.token)?.nickname).toBe('Ann');
});

test('a player can leave before the start only', () => {
  const { game, code, join } = room();
  const ann = join('Ann');
  const bob = join('Bob');
  game.leave(ann.playerId);
  expect(game.playerByToken(ann.token)).toBeNull();
  game.changeStatus(code, 'start');
  expect(() => game.leave(bob.playerId)).toThrow(withCode('NOT_ALLOWED'));
});

test('kicking removes a player of that room', () => {
  const { game, code, join } = room();
  const ann = join('Ann');
  const other = game.createSession({ name: 'B', settings: settings() });
  expect(() => game.kick(other.code, ann.playerId)).toThrow(withCode('NOT_FOUND'));
  game.kick(code, ann.playerId);
  expect(game.playerByToken(ann.token)).toBeNull();
  expect(game.lobbyPlayers(code)).toEqual([]);
});

test('starting needs a player and at least one question', () => {
  const { game, code, join } = room({ questions: [question({ realm: 7 })] });
  expect(() => game.changeStatus(code, 'start')).toThrow(withCode('NO_PLAYERS'));
  join('Ann');
  expect(() => game.changeStatus(code, 'start')).toThrow(withCode('NO_QUESTIONS'));
  expect(game.publicRoom(code).status).toBe('waiting');
});

test('a started session keeps its own copy of the questions', () => {
  const { db, game, code, join } = room({ questions: [question(), question({ realm: 2 }), question({ realm: 3 })] });
  join('Ann');
  expect(game.hostView(code).questionCount).toBe(2);
  game.changeStatus(code, 'start');
  const copies = () => db.prepare('SELECT * FROM session_questions ORDER BY position').all();
  const before = copies();
  expect(before).toHaveLength(2);
  const bank = questionsRepo(db);
  const [first, second] = bank.list();
  bank.update(first.id, question({ question: 'Changed' }));
  bank.remove(second.id);
  expect(copies()).toEqual(before);
});

test('only sensible status changes are allowed', () => {
  const { game, code, join } = room();
  join('Ann');
  expect(() => game.changeStatus(code, 'pause')).toThrow(withCode('NOT_ALLOWED'));
  expect(game.changeStatus(code, 'start')).toMatchObject({ status: 'active', startedAt: expect.any(Number) });
  expect(game.changeStatus(code, 'pause').status).toBe('paused');
  expect(() => game.changeStatus(code, 'pause')).toThrow(withCode('NOT_ALLOWED'));
  expect(game.changeStatus(code, 'resume').status).toBe('active');
  expect(game.changeStatus(code, 'end')).toMatchObject({ status: 'completed', endedAt: expect.any(Number) });
  expect(() => game.changeStatus(code, 'resume')).toThrow(withCode('NOT_ALLOWED'));
});

test('after a restart, running games are paused and the rest are left alone', () => {
  const { game } = makeGame();
  const start = (name: string) => {
    const { code } = game.createSession({ name, settings: settings() });
    game.join({ code, nickname: 'Ann', avatar: 'x' });
    game.changeStatus(code, 'start');
    return code;
  };
  const waiting = game.createSession({ name: 'waiting', settings: settings() }).code;
  const active = start('active');
  const paused = start('paused');
  game.changeStatus(paused, 'pause');
  const completed = start('completed');
  game.changeStatus(completed, 'end');

  expect(game.recoverAfterRestart()).toBe(2);
  expect([waiting, active, paused, completed].map((c) => game.publicRoom(c).status)).toEqual([
    'waiting',
    'paused',
    'paused',
    'completed',
  ]);
});

test('sessions are listed newest first and deleted with their players', () => {
  const { game, clock, code, join } = room();
  const ann = join('Ann');
  clock.advance(1000);
  const b = game.createSession({ name: 'B', settings: settings() });
  clock.advance(1000);
  const c = game.createSession({ name: 'C', settings: settings() });
  const cid = game.join({ code: c.code, nickname: 'Cat', avatar: 'x' }).playerId;
  expect(game.listSessions().map((s) => [s.name, s.playerCount])).toEqual([
    ['C', 1],
    ['B', 0],
    ['Class 1', 1],
  ]);
  expect(game.deleteSession(code)).toEqual({ playerIds: [ann.playerId] });
  expect(game.playerByToken(ann.token)).toBeNull();
  expect(() => game.deleteSession(code)).toThrow(withCode('NOT_FOUND'));
  expect(game.deleteAllSessions()).toEqual([
    { code: c.code, playerIds: [cid] },
    { code: b.code, playerIds: [] },
  ]);
  expect(game.listSessions()).toEqual([]);
});

test('the host view, leaderboard and race start empty-handed', () => {
  const { game, code, join } = room({ questions: [question(), question({ realm: 2 })] });
  const id = join('Ann').playerId;
  game.changeStatus(code, 'start');
  const who = { id, nickname: 'Ann', avatar: '🧙' };
  const race = { ...who, realm: 1, overall: 0, total: 2, status: 'playing' };
  expect(game.race(code)).toEqual([race]);
  expect(game.leaderboard(code)).toEqual([{ ...who, rank: 1, xp: 0 }]);
  expect(game.hostView(code)).toMatchObject({
    session: { code, status: 'active' },
    players: [{ ...race, xp: 0, correct: 0, answered: 0, connected: false }],
    questionCount: 2,
  });
});
