import { expect, test } from 'vitest';
import { levelFor } from './levels.ts';

test.each([
  [0, 1, 'Novice'],
  [99, 1, 'Novice'],
  [100, 2, 'Apprentice'],
  [3199, 9, 'Legend'],
  [5000, 10, 'Mythic'],
])('%i XP is level %i', (xp, level, title) => {
  expect(levelFor(xp)).toMatchObject({ level, title });
});

test('shows progress inside the level', () => {
  expect(levelFor(150)).toMatchObject({ xpIntoLevel: 50, xpForLevel: 150, xpToNext: 100 });
});

test('the last level has nothing left to earn', () => {
  expect(levelFor(5000).xpToNext).toBe(0);
});
