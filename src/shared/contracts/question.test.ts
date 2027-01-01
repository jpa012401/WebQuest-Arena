import { expect, test } from 'vitest';
import bank from '../../server/db/questions.json' with { type: 'json' };
import { ALL_REALMS } from '../rules/constants.ts';
import { validateQuestion } from './question.ts';

const base = { realm: 1, difficulty: 1, question: 'A long enough question?', xp_value: 10, time_limit: 30 };
const mcq = { ...base, type: 'mcq', options: ['a', 'b'], correct_answer: 'a' };
const matching = { ...base, type: 'matching', left_items: ['1', '2'], right_items: ['x', 'y'], correct_answer: 'x,y' };
const dragdrop = { ...base, type: 'dragdrop', options: ['a', 'b'], correct_answer: 'b,a' };
const blanks = { ...base, type: 'multiblanks', code_snippet: '______: ______', correct_answer: 'a,b' };
const spot = { ...base, type: 'spoterror', code_snippet: 'one\ntwo', correct_answer: '2' };

const errorsOf = (q: unknown) => {
  const r = validateQuestion(q);
  return r.ok ? '' : r.errors.join('\n');
};

test('every question in the bank is valid', () => {
  expect(bank).toHaveLength(108);
  expect(new Set(bank.map((q) => q.realm))).toEqual(new Set(ALL_REALMS));
  for (const q of bank) expect(errorsOf(q), q.question).toBe('');
});

test.each([
  ['an answer that is not an option', { ...mcq, correct_answer: 'c' }, 'correct_answer'],
  ['a duplicate option', { ...mcq, options: ['a', 'A'] }, 'options'],
  ['a line past the end of the code', { ...spot, correct_answer: '3' }, 'correct_answer'],
  ['a line that is not a number', { ...spot, correct_answer: 'two' }, 'correct_answer'],
  ['matching lists of different lengths', { ...matching, right_items: ['x', 'y', 'z'] }, 'right_items'],
  ['a realm that does not exist', { ...mcq, realm: 10 }, 'realm: must be a number from 1 to 9'],
  ['too much XP', { ...mcq, xp_value: 101 }, 'xp_value'],
  ['too little time', { ...mcq, time_limit: 4 }, 'time_limit'],
  ['a comma in a matching item', { ...matching, right_items: ['x, z', 'y'], correct_answer: 'x, z,y' }, 'comma'],
  ['a comma in an ordering item', { ...dragdrop, options: ['a,c', 'b'], correct_answer: 'b,a,c' }, 'comma'],
  ['a comma in a blank', { ...blanks, correct_answer: 'a,b,c' }, 'comma'],
  ['an ordering answer that leaves an item out', { ...dragdrop, correct_answer: 'a' }, 'correct_answer'],
  ['two matching items that look the same', { ...matching, right_items: ['x', 'X'], correct_answer: 'x,X' }, 'different'],
  ['a matching answer that uses an item twice', { ...matching, correct_answer: 'x,x' }, 'correct_answer'],
  ['a line number with a zero in front', { ...spot, correct_answer: '02' }, 'correct_answer'],
  ['a typed answer over two lines', { ...base, type: 'code', code_snippet: '______', correct_answer: 'a\nb' }, 'line break'],
  ['no code for a code question', { ...base, type: 'code', correct_answer: 'x' }, 'code_snippet'],
])('refuses %s', (_name, question, expected) => {
  expect(errorsOf(question)).toContain(expected);
});

test('fills in defaults and drops unknown fields', () => {
  const r = validateQuestion({ ...base, type: 'truefalse', correct_answer: 'True', id: 9, nonsense: 1 });
  expect(r).toMatchObject({
    ok: true,
    question: { options: ['True', 'False'], hint: null, hint_penalty: 25, partial_credit: false, multi_select: false },
  });
  expect(r.ok && 'nonsense' in r.question).toBe(false);
});

test('says what is wrong in plain words', () => {
  const result = validateQuestion({ realm: 1, type: 'essay', difficulty: 9, question: 5, xp_value: 'many' });
  expect(result).toEqual({
    ok: false,
    errors: [
      'type: must be one of mcq, truefalse, code, dragdrop, spoterror, outputpredict, matching, multiblanks, visualmatch',
      'difficulty: must be from 1 to 4',
      'question: must be text',
      'correct_answer: is missing',
      'xp_value: must be a whole number',
    ],
  });
});
