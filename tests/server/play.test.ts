import { expect, test } from 'vitest';
import { REALM_BONUS_XP } from '../../src/shared/rules/constants.ts';
import type { SessionSettings } from '../../src/shared/contracts/game.ts';
import type { NewQuestion } from '../../src/shared/contracts/question.ts';
import { makeGame, question, settings, withCode } from './helpers.ts';

/** A started game with one player. Two questions in realm 1 and one in realm 2 unless given. */
function started(
  questions: NewQuestion[] = [question(), question(), question({ realm: 2 })],
  over: Partial<SessionSettings> = {},
) {
  const made = makeGame({ questions });
  const { game } = made;
  const { code } = game.createSession({ name: 'Class 1', settings: settings(over) });
  const { playerId: id } = game.join({ code, nickname: 'Ann', avatar: '🧙' });
  game.changeStatus(code, 'start');
  const open = () => game.openNext(id).question!;
  const answer = (given = 'right') => game.submit(id, open().id, given);
  const giveXp = (xp: number) => made.db.prepare('UPDATE players SET xp = ? WHERE id = ?').run(xp, id);
  return { ...made, code, id, open, answer, giveXp };
}

test('Next opens the first question, and asking again changes nothing', () => {
  const { game, id, clock } = started();
  expect(game.playState(id)).toMatchObject({ phase: 'ready', paused: false, question: null, result: null });
  const first = game.openNext(id);
  expect(first).toMatchObject({
    phase: 'question',
    progress: { realm: 1, inRealm: 1, realmTotal: 2, overall: 0, total: 3 },
    question: { deadline: clock.now() + 30_000, limitMs: 30_000, hint: null, powerups: [] },
  });
  clock.advance(5000);
  expect(game.openNext(id).question).toEqual(first.question);
  expect(game.playState(id).question).toEqual(first.question);
});

test('the answer is sent only after the student has answered', () => {
  const { game, id } = started([question({ type: 'code', options: null, correct_answer: 'SECRET', hint: 'SECRET-HINT' })]);
  const { question: q } = game.openNext(id);
  expect(JSON.stringify(game.playState(id))).not.toContain('SECRET');
  const result = game.submit(id, q!.id, 'secret');
  expect(result).toMatchObject({ outcome: 'correct', correctAnswer: 'SECRET', explanation: 'SECRET-EXPLANATION' });
  expect(game.playState(id).result).toEqual(result);
});

test('a correct answer scores with the speed bonus, combo and hint penalty', () => {
  const { game, id, open, answer } = started();
  expect(answer()).toMatchObject({ outcome: 'correct', xpEarned: 15, speedBonus: 5, multiplier: 1, streak: 1, totalXp: 15 });
  const q = open();
  game.useHint(id, q.id);
  expect(game.submit(id, q.id, 'RIGHT ')).toMatchObject({ xpEarned: 13, multiplier: 1.25, hintPenaltyPct: 25, streak: 2 });
});

test('a partial answer scores a share and a wrong one resets the streak', () => {
  const blanks = question({ type: 'multiblanks', options: null, correct_answer: 'a,b', partial_credit: true });
  const { answer } = started([question(), blanks, question()]);
  answer();
  expect(answer('a,x')).toMatchObject({ outcome: 'partial', xpEarned: 3, streak: 1, correctCount: 1, totalCount: 2 });
  expect(answer('wrong1')).toMatchObject({ outcome: 'wrong', xpEarned: 0, streak: 0 });
});

test('sending the same answer twice returns the first result and scores once', () => {
  const { game, id, open, clock } = started();
  const q = open();
  const first = game.submit(id, q.id, 'right');
  clock.advance(60_000);
  expect(game.submit(id, q.id, 'wrong1')).toEqual(first);
  expect(game.playState(id).player.xp).toBe(15);
});

test('only the open question can be answered, within a sensible length', () => {
  const { game, id, open } = started();
  expect(() => game.submit(id, 1, 'right')).toThrow(withCode('NOT_ALLOWED'));
  const q = open();
  expect(() => game.submit(id, q.id + 1, 'right')).toThrow(withCode('NOT_ALLOWED'));
  expect(() => game.useHint(id, q.id + 1)).toThrow(withCode('NOT_ALLOWED'));
  expect(() => game.usePowerup(id, q.id + 1, 'skip')).toThrow(withCode('NOT_ALLOWED'));
  expect(() => game.submit(id, q.id, 'x'.repeat(2001))).toThrow(withCode('INVALID_INPUT'));
});

test('an empty answer at the deadline is wrong, and any answer after the grace is a timeout', () => {
  const { game, id, open, answer, clock } = started();
  answer();
  const q = open();
  clock.advance(32_000);
  expect(game.submit(id, q.id, '')).toMatchObject({ outcome: 'wrong', xpEarned: 0 });

  const late = started();
  const lateQ = late.open();
  late.clock.advance(32_001);
  expect(late.game.submit(late.id, lateQ.id, 'right')).toMatchObject({ outcome: 'timeout', xpEarned: 0, streak: 0 });
});

test('a question that ran out while the student was away counts as its full limit', () => {
  const { db, game, id, open, clock } = started();
  open();
  clock.advance(600_000);
  expect(game.playState(id)).toMatchObject({ phase: 'result', question: null, result: { outcome: 'timeout', given: '' } });
  expect(db.prepare('SELECT time_taken_ms AS t FROM attempts').get()).toEqual({ t: 30_000 });
  expect(game.openNext(id)).toMatchObject({ phase: 'question', progress: { inRealm: 2, overall: 1 } });
});

test('nothing can be done while paused, and the question is hidden', () => {
  const { game, code, id, open } = started();
  const q = open();
  game.changeStatus(code, 'pause');
  expect(game.playState(id)).toMatchObject({ phase: 'question', paused: true, question: null });
  expect(() => game.submit(id, q.id, 'right')).toThrow(withCode('SESSION_PAUSED'));
  expect(() => game.useHint(id, q.id)).toThrow(withCode('SESSION_PAUSED'));
  expect(() => game.usePowerup(id, q.id, 'skip')).toThrow(withCode('SESSION_PAUSED'));
  expect(() => game.openNext(id)).toThrow(withCode('SESSION_PAUSED'));
});

test('a pause moves the deadline and costs no speed bonus', () => {
  const { game, code, id, open, clock } = started();
  const q = open();
  clock.advance(2000);
  game.changeStatus(code, 'pause');
  clock.advance(180_000);
  game.changeStatus(code, 'resume');
  expect(game.playState(id).question!.deadline).toBe(q.deadline! + 180_000);
  clock.advance(3000);
  expect(game.submit(id, q.id, 'right').speedBonus).toBe(5);
});

test('the time limit the host chose is the one used', () => {
  expect(started(undefined, { timeLimit: 60 }).open().limitMs).toBe(60_000);

  const none = started(undefined, { timeLimit: null });
  const q = none.open();
  expect(q).toMatchObject({ limitMs: null, deadline: null });
  none.clock.advance(3_600_000);
  expect(none.game.submit(none.id, q.id, 'right')).toMatchObject({ outcome: 'correct', speedBonus: 0 });
  expect(none.answer().speedBonus).toBe(5);
});

test('skip takes its XP and closes the question together', () => {
  const { game, id, open, giveXp } = started();
  const q = open();
  giveXp(9);
  expect(() => game.usePowerup(id, q.id, 'skip')).toThrow(withCode('NOT_ENOUGH_XP'));
  expect(game.playState(id)).toMatchObject({ phase: 'question', player: { xp: 9 }, question: { powerups: [] } });
  giveXp(10);
  const reply = game.usePowerup(id, q.id, 'skip');
  expect(reply).toMatchObject({ xp: 0, result: { outcome: 'skipped', xpEarned: 0, streak: 0, totalXp: 0 } });
  expect(game.usePowerup(id, q.id, 'skip')).toEqual(reply);
});

test('a repeated hint or power-up is charged once', () => {
  const { game, id, open, giveXp } = started();
  giveXp(100);
  const q = open();
  const hint = game.useHint(id, q.id);
  expect(hint).toMatchObject({ text: 'The correct answer starts with "R"', penaltyPct: 25 });
  expect(game.useHint(id, q.id)).toEqual(hint);

  const freeze = game.usePowerup(id, q.id, 'timeFreeze');
  expect(freeze).toMatchObject({ xp: 85, deadline: q.deadline! + 10_000, result: null });
  expect(game.usePowerup(id, q.id, 'timeFreeze')).toEqual(freeze);

  const fifty = game.usePowerup(id, q.id, 'fiftyFifty');
  expect(fifty.xp).toBe(65);
  expect(fifty.removedOptions).toHaveLength(2);
  expect(fifty.removedOptions).not.toContain('right');
  expect(game.usePowerup(id, q.id, 'fiftyFifty')).toEqual(fifty);
  expect(game.playState(id).question).toMatchObject({
    hint: hint.text,
    powerups: ['timeFreeze', 'fiftyFifty'],
    removed_options: fifty.removedOptions,
    deadline: freeze.deadline,
  });
});

test('power-ups that make no sense for the question are refused', () => {
  const { game, id, open, giveXp } = started([question({ type: 'code', options: null })], { timeLimit: null });
  giveXp(100);
  const q = open();
  expect(() => game.usePowerup(id, q.id, 'timeFreeze')).toThrow(withCode('UNAVAILABLE'));
  expect(() => game.usePowerup(id, q.id, 'fiftyFifty')).toThrow(withCode('UNAVAILABLE'));
  expect(game.playState(id).player.xp).toBe(100);
});

test('finishing a realm pays its bonus once, then the next realm starts at its first question', () => {
  const { game, id, open, answer, clock } = started();
  clock.advance(1000);
  expect(answer().realmComplete).toBeNull();
  const q = open();
  clock.advance(4000);
  const last = game.submit(id, q.id, 'wrong1');
  expect(last.realmComplete).toEqual({ realm: 1, scorePct: 50, timeMs: 4000, bonusXp: REALM_BONUS_XP, nextRealm: 2 });
  expect(last).toMatchObject({ xpEarned: 0, totalXp: 65, questComplete: null });
  expect(game.submit(id, q.id, 'wrong1')).toEqual(last);
  expect(game.openNext(id)).toMatchObject({
    progress: { realm: 2, inRealm: 1, realmTotal: 1, overall: 2 },
    player: { xp: 65 },
  });
});

test('the last answer finishes the quest', () => {
  const { game, code, id, answer, clock } = started();
  answer();
  answer();
  const last = answer();
  const { xp } = game.playState(id).player;
  expect(last).toMatchObject({ realmComplete: { realm: 2, nextRealm: null }, totalXp: xp });
  expect(last.questComplete).toMatchObject({ totalXp: xp, timeMs: 0 });
  expect(last.questComplete!.badges.map((b) => b.id)).toContain('perfectionist');
  clock.advance(1000);
  expect(game.playState(id)).toMatchObject({ phase: 'finished', result: last, progress: { overall: 3, total: 3 } });
  expect(game.openNext(id).phase).toBe('finished');
  expect(game.race(code)[0]).toMatchObject({ status: 'finished', realm: 2, overall: 3 });
  expect(game.hostView(code).players[0]).toMatchObject({ correct: 3, answered: 3 });
});

test('each badge is announced once', () => {
  const { game, id, answer } = started();
  expect(answer().newBadges.map((b) => b.id)).toEqual(['first_blood', 'quick_draw']);
  answer();
  answer();
  expect(answer).toThrow();
  const ids = game.review(id).player.badges.map((b) => b.id);
  expect(new Set(ids).size).toBe(ids.length);
  expect(ids).toContain('speedrunner');
});

test('a badge for using hints comes with the hint', () => {
  const { game, id, open } = started(Array.from({ length: 10 }, () => question()));
  const replies = Array.from({ length: 10 }, () => {
    const q = open();
    const reply = game.useHint(id, q.id);
    game.submit(id, q.id, 'wrong1');
    return reply.newBadges.map((b) => b.id);
  });
  expect(replies.flat()).toEqual(['hint_hunter']);
  expect(replies[9]).toEqual(['hint_hunter']);
});

test('a student who joins during a pause starts when the host resumes', () => {
  const { game, code } = started();
  game.changeStatus(code, 'pause');
  const { playerId } = game.join({ code, nickname: 'Late', avatar: 'x' });
  expect(game.playState(playerId)).toMatchObject({ phase: 'ready', paused: true });
  expect(() => game.openNext(playerId)).toThrow(withCode('SESSION_PAUSED'));
  game.changeStatus(code, 'resume');
  expect(game.openNext(playerId).phase).toBe('question');
});

test('before the start there is only the lobby, which knows how many questions are coming', () => {
  const { game } = makeGame({ questions: [question(), question({ realm: 2 }), question({ realm: 3 })] });
  const { code } = game.createSession({ name: 'A', settings: settings() });
  const { playerId } = game.join({ code, nickname: 'Ann', avatar: 'x' });
  expect(game.playState(playerId)).toMatchObject({ phase: 'lobby', question: null, progress: { realm: 1, overall: 0, total: 2 } });
  expect(() => game.openNext(playerId)).toThrow(withCode('NOT_ACTIVE'));
});

test('ending drops a question still in time and keeps one that ran out', () => {
  const { game, code, id, open, answer, clock } = started();
  const { playerId: bob } = game.join({ code, nickname: 'Bob', avatar: 'x' });
  answer();
  open();
  clock.advance(40_000);
  const bobQ = game.openNext(bob).question!;
  game.changeStatus(code, 'end');
  expect(game.review(id).answers.map((a) => a.outcome)).toEqual(['correct', 'timeout']);
  expect(game.review(bob).answers).toEqual([]);
  expect(game.playState(bob)).toMatchObject({ phase: 'ended', question: null });
  expect(() => game.submit(bob, bobQ.id, 'right')).toThrow(withCode('SESSION_ENDED'));
  expect(() => game.openNext(bob)).toThrow(withCode('SESSION_ENDED'));
  expect(game.hostView(code).players.map((p) => p.answered)).toEqual([2, 0]);
});

test('a server restart loses nothing and gives the open question its full time', () => {
  const before = started();
  before.answer();
  before.giveXp(100);
  const q = before.open();
  const hint = before.game.useHint(before.id, q.id).text;
  before.game.usePowerup(before.id, q.id, 'fiftyFifty');
  before.clock.advance(20_000);
  before.db.close();

  const { game, clock } = makeGame({ path: before.path, now: before.clock.now() + 900_000 });
  game.recoverAfterRestart();
  expect(game.playState(before.id)).toMatchObject({ paused: true, player: { xp: 80, streak: 1 } });
  clock.advance(60_000);
  game.changeStatus(before.code, 'resume');
  const after = game.playState(before.id).question!;
  expect(after).toMatchObject({ id: q.id, hint, powerups: ['fiftyFifty'], deadline: clock.now() + 30_000 });
  clock.advance(1000);
  expect(game.submit(before.id, q.id, 'right')).toMatchObject({ speedBonus: 5, streak: 2 });
});

test('a review holds only that student and only finished questions', () => {
  const { game, code, id, open, clock } = started();
  const { playerId: bob } = game.join({ code, nickname: 'Bob', avatar: 'x' });
  const q = open();
  clock.advance(7000);
  game.submit(id, q.id, 'wrong1');
  open();
  game.openNext(bob);
  expect(game.review(id)).toMatchObject({
    player: { nickname: 'Ann', totalXp: 0, badges: [] },
    session: { code, name: 'Class 1' },
    answers: [{ questionId: q.id, given: 'wrong1', timeTakenMs: 7000, question: { id: q.id, correct_answer: 'right' } }],
  });
  expect(game.review(id).answers).toHaveLength(1);
  expect(game.review(bob).answers).toEqual([]);
  expect(() => game.review('nobody')).toThrow(withCode('NOT_FOUND'));
});
