import { expect, test } from 'vitest';
import { ALL_REALMS } from '../../../shared/rules/constants.ts';
import { commonMistake, filledCode, learningLinks, proTip, topicTags } from './learning.ts';
import { sampleReview } from './sampleReview.ts';

const [first, , ordering, skipped, code] = sampleReview.answers;

test('tags name the topic, the kind of question and a matching sub-topic', () => {
  expect(topicTags(first.question)).toEqual(['HTML5 Basics', 'Concept Check']);
  const semantic = { ...first.question, question: 'Which semantic tag?' };
  expect(topicTags(semantic)).toEqual(['HTML5 Basics', 'Concept Check', 'Semantic HTML']);
});

test('the same question always gets the same tip', () => {
  expect(proTip(first.question)).toBe('Always include the alt attribute on images for accessibility.');
  expect(proTip(first.question)).toBe(proTip(first.question));
});

test('explains a mistake only when there was an answer', () => {
  const wrong = { ...first, outcome: 'wrong', given: 'b' } as const;
  expect(commonMistake(wrong)).toContain('You selected "b" but the correct answer was "p"');
  expect(commonMistake(ordering)).toContain('logical sequence');
  expect(commonMistake(first)).toBeNull();
  expect(commonMistake(skipped)).toBeNull();
});

test('fills the blanks of a code question', () => {
  expect(filledCode(code.question)).toBe('a === b');
  expect(filledCode({ ...code.question, type: 'multiblanks', code_snippet: '____ $& ____', correct_answer: 'x, $1' })).toBe('x $& $1');
  expect(filledCode(first.question)).toBeNull();
});

test('every realm has links', () => {
  for (const realm of ALL_REALMS) expect(learningLinks({ ...first.question, realm })).toHaveLength(3);
});
