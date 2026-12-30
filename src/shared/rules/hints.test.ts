import { expect, test } from 'vitest';
import type { NewQuestion } from '../contracts/question.ts';
import { hintFor } from './hints.ts';

const q = (over: Partial<NewQuestion>) => ({
  type: 'mcq' as const,
  correct_answer: '<nav>',
  hint: null,
  left_items: null,
  ...over,
});
const first = () => 0;

test('the written hint wins', () => {
  expect(hintFor(q({ hint: 'Think short.' }), first)).toBe('Think short.');
});

test.each<[string, Partial<NewQuestion>, string]>([
  ['mcq', {}, 'The correct answer starts with "<"'],
  ['truefalse', { type: 'truefalse', correct_answer: 'True' }, 'Think about the exact definition or rule being tested here.'],
  ['code with =', { type: 'code', correct_answer: 'a = b' }, 'The answer involves an assignment or comparison operator.'],
  ['short code', { type: 'code', correct_answer: 'target' }, 'The answer is 6 character(s) long.'],
  ['long code', { type: 'code', correct_answer: 'addEventListener' }, 'Check the syntax requirements for this type of statement.'],
  ['one error', { type: 'spoterror', correct_answer: '2' }, 'Focus on checking each line for syntax errors, missing attributes, or typos.'],
  ['two errors', { type: 'spoterror', correct_answer: '2,5' }, 'There are 2 errors to find. Check for common issues like typos, missing syntax, or incorrect attribute names.'],
  ['matching', { type: 'matching', left_items: ['a', 'b'], correct_answer: 'x,y' }, '"a" matches with "x"'],
  ['multiblanks', { type: 'multiblanks', correct_answer: 'font-size,line-height' }, 'The first blank is "f..." (9 characters)'],
  ['dragdrop', { type: 'dragdrop', correct_answer: 'open,close' }, 'The first item in the correct order starts with "O..."'],
])('writes a hint for %s', (_name, over, hint) => {
  expect(hintFor(q(over), first)).toBe(hint);
});
