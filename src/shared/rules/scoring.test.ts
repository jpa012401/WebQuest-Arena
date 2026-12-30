import { expect, test } from 'vitest';
import { scoreAnswer } from './scoring.ts';

const right = { isCorrect: true, credit: 1, correctCount: 1, totalCount: 1 };
const half = { isCorrect: false, credit: 0.5, correctCount: 1, totalCount: 2 };
const wrong = { isCorrect: false, credit: 0, correctCount: 0, totalCount: 1 };
const base = { baseXp: 10, check: right, timeTakenMs: 5_000, speedLimitSec: 20, streak: 0, hintPenaltyPct: 0 };

test('a fast right answer earns the speed bonus and starts a streak', () => {
  expect(scoreAnswer(base)).toEqual({ xp: 15, speedBonus: 5, multiplier: 1, streak: 1 });
});

test('exactly half the time is not fast', () => {
  expect(scoreAnswer({ ...base, timeTakenMs: 10_000 })).toMatchObject({ xp: 10, speedBonus: 0 });
});

test.each([
  [1, 1.25, 18],
  [2, 1.5, 22],
  [3, 1.75, 26],
  [4, 2, 30],
  [5, 2.5, 37],
  [20, 2.5, 37],
])('a streak of %i before the answer multiplies by %f', (streak, multiplier, xp) => {
  expect(scoreAnswer({ ...base, streak })).toEqual({ xp, speedBonus: 5, multiplier, streak: streak + 1 });
});

test('a hint takes its share after the combo', () => {
  expect(scoreAnswer({ ...base, streak: 5, hintPenaltyPct: 25 }).xp).toBe(27);
});

test('a partly right answer earns 25% to 50% and leaves the streak alone', () => {
  const partial = { ...base, baseXp: 20, check: half, streak: 3 };
  expect(scoreAnswer(partial)).toEqual({ xp: 7, speedBonus: 0, multiplier: 1, streak: 3 });
  expect(scoreAnswer({ ...partial, hintPenaltyPct: 25 }).xp).toBe(5);
});

test('a wrong answer earns nothing and ends the streak', () => {
  expect(scoreAnswer({ ...base, check: wrong, streak: 4 })).toEqual({ xp: 0, speedBonus: 0, multiplier: 1, streak: 0 });
});
