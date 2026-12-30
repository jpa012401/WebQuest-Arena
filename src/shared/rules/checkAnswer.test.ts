import { expect, test } from 'vitest';
import { checkAnswer } from './checkAnswer.ts';
import type { QuestionType } from './constants.ts';

const q = (type: QuestionType, correct_answer: string, extra = {}) => ({
  type,
  correct_answer,
  partial_credit: false,
  multi_select: false,
  ...extra,
});
const partial = { partial_credit: true };

test.each<[QuestionType, string, string, string]>([
  ['mcq', '<nav>', ' <NAV> ', '<div>'],
  ['truefalse', 'False', 'false', 'True'],
  ['outputpredict', '15', '15', '510'],
  ['visualmatch', 'color: red;', 'color: red;', 'color: blue;'],
  ['code', 'a,b', 'a, b', 'a,c'],
  ['dragdrop', 'a,b,c', 'a,b,c', 'b,a,c'],
  ['matching', 'a,b', 'a,b', 'b,a'],
  ['multiblanks', 'a,b', 'A , b', 'a,x'],
  ['spoterror', '2', '2', '3'],
])('%s accepts the right answer and refuses a wrong one', (type, correct, right, wrong) => {
  expect(checkAnswer(q(type, correct), right)).toMatchObject({ isCorrect: true, credit: 1 });
  expect(checkAnswer(q(type, correct), wrong)).toMatchObject({ isCorrect: false, credit: 0 });
  expect(checkAnswer(q(type, correct), '').isCorrect).toBe(false);
});

test('partial credit counts the right parts', () => {
  expect(checkAnswer(q('matching', 'a,b,c,d', partial), 'a,b,d,c')).toEqual({
    isCorrect: false,
    credit: 0.5,
    correctCount: 2,
    totalCount: 4,
  });
  expect(checkAnswer(q('multiblanks', 'a,b', partial), 'a,x').credit).toBe(0.5);
  expect(checkAnswer(q('dragdrop', 'a,b', partial), 'a,b').isCorrect).toBe(true);
});

test('several error lines can come in any order', () => {
  expect(checkAnswer(q('spoterror', '2,5', { multi_select: true }), '5,2').isCorrect).toBe(true);
});

test('a wrong line cancels a right one', () => {
  expect(checkAnswer(q('spoterror', '2,5', { multi_select: true, ...partial }), '2,3').credit).toBe(0);
});

test('the same line twice counts once', () => {
  const answer = checkAnswer(q('spoterror', '2,5', { multi_select: true, ...partial }), '2,2');
  expect(answer).toMatchObject({ isCorrect: false, credit: 0.5 });
});

test.each([
  ['“_blank”', '"_blank"'],
  ['"_blank"', '“_blank”'],
  ['‘a’', "'a'"],
])('curly and straight quotes are the same answer: %s and %s', (correct, given) => {
  expect(checkAnswer(q('code', correct), given).isCorrect).toBe(true);
});
