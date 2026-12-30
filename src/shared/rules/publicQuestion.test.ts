import { expect, test } from 'vitest';
import bank from '../../../server/data/questions.json' with { type: 'json' };
import { validateQuestion, type Question } from '../contracts/question.ts';
import { makeOrder, toPublicQuestion, wrongOptionsToRemove } from './publicQuestion.ts';

const questions: Question[] = bank.map((raw, i) => {
  const r = validateQuestion(raw);
  if (!r.ok) throw new Error(r.errors.join());
  return { ...r.question, id: i + 1 };
});
const ofType = (type: Question['type']) => questions.find((q) => q.type === type)!;
const zero = () => 0; // always picks the first remaining item, which rotates the list

test('no question gives away its answer, explanation or hint', () => {
  for (const q of questions) {
    const seen = toPublicQuestion(q, makeOrder(q, zero), []);
    for (const key of ['correct_answer', 'explanation', 'hint']) expect(seen).not.toHaveProperty(key);
    if (q.explanation) expect(JSON.stringify(seen)).not.toContain(JSON.stringify(q.explanation));
  }
});

test('matching items and ordering options are shuffled, and the order can be replayed', () => {
  for (const [type, field] of [['matching', 'right_items'], ['dragdrop', 'options']] as const) {
    const q = ofType(type);
    const order = makeOrder(q, zero);
    const seen = toPublicQuestion(q, order, [])[field]!;
    expect(seen).not.toEqual(q[field]);
    expect([...seen].sort()).toEqual([...q[field]!].sort());
    expect(toPublicQuestion(q, order, [])[field]).toEqual(seen);
  }
});

test('choices keep their order', () => {
  const q = ofType('mcq');
  expect(toPublicQuestion(q, makeOrder(q, zero), []).options).toEqual(q.options);
});

test('each type carries what its page needs', () => {
  const see = (q: Question) => toPublicQuestion(q, makeOrder(q, zero), []);
  expect(see({ ...ofType('spoterror'), correct_answer: '2,5', multi_select: true }).error_count).toBe(2);
  expect(see(ofType('multiblanks')).blank_count).toBe(2);
  expect(see(ofType('visualmatch')).target_css).toBe(ofType('visualmatch').correct_answer);
  expect(see(ofType('mcq'))).toMatchObject({ error_count: null, blank_count: null, target_css: null });
});

test('50/50 removes two wrong options, or one when there are only two', () => {
  const q = ofType('mcq');
  for (const r of [0, 0.3, 0.6, 0.99]) {
    const removed = wrongOptionsToRemove(q, () => r);
    expect(new Set(removed).size).toBe(2);
    expect(removed).not.toContain(q.correct_answer);
  }
  expect(wrongOptionsToRemove({ ...q, options: ['x', q.correct_answer] }, zero)).toEqual(['x']);
});
