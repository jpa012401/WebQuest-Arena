import { expect, test } from 'vitest';
import { reviewStats } from './reviewStats.ts';
import { sampleReview } from './sampleReview.ts';

test('counts only fully right answers as correct', () => {
  const stats = reviewStats(sampleReview);
  expect(stats).toMatchObject({ total: 5, correct: 2, incorrect: 3, accuracy: 40, avgTimeMs: 6000, xpEarned: 28 });
});

test('groups by realm, with types, difficulties and times', () => {
  const [one, two] = reviewStats(sampleReview).byRealm;
  expect(one).toMatchObject({ realm: 1, total: 3, correct: 2, accuracy: 67, xpEarned: 25, fastestMs: 2000, slowestMs: 9000 });
  expect(one.byType).toEqual([
    { type: 'mcq', total: 2, correct: 2, accuracy: 100, avgTimeMs: 3000 },
    { type: 'dragdrop', total: 1, correct: 0, accuracy: 0, avgTimeMs: 9000 },
  ]);
  expect(one.byDifficulty).toEqual([
    { difficulty: 1, total: 2, correct: 2, accuracy: 100 },
    { difficulty: 3, total: 1, correct: 0, accuracy: 0 },
  ]);
  expect(two).toMatchObject({ realm: 2, total: 2, correct: 0, accuracy: 0 });
});

test('groups by question type', () => {
  expect(reviewStats(sampleReview).byType.map((t) => [t.type, t.correct, t.total])).toEqual([
    ['mcq', 2, 3],
    ['code', 0, 1],
    ['dragdrop', 0, 1],
  ]);
});

test('weak areas are the realms under 70%, weakest first', () => {
  expect(reviewStats(sampleReview).weakAreas.map((r) => r.realm)).toEqual([2, 1]);
});

test('counts the hardest questions too', () => {
  const [first] = sampleReview.answers;
  const review = { ...sampleReview, answers: [{ ...first, question: { ...first.question, difficulty: 4 } }] };
  expect(reviewStats(review).byRealm[0].byDifficulty).toEqual([{ difficulty: 4, total: 1, correct: 1, accuracy: 100 }]);
});

test('an empty review has no numbers to divide by', () => {
  expect(reviewStats({ ...sampleReview, answers: [] })).toMatchObject({ total: 0, accuracy: 0, avgTimeMs: 0, byRealm: [] });
});
