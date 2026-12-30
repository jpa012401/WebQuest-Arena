import type { Question } from '../contracts/question.ts';

export type CheckResult = {
  isCorrect: boolean;
  /** Share of the answer that is right, from 0 to 1. Only 0 or 1 without partial credit. */
  credit: number;
  correctCount: number;
  totalCount: number;
};
export type Checkable = Pick<Question, 'type' | 'correct_answer' | 'partial_credit' | 'multi_select'>;

/** Phones and word processors swap typed quotes for curly ones, which are wrong in code. */
export const straightQuotes = (text: string): string => text.replace(/[‘’‚‛]/g, "'").replace(/[“”„‟]/g, '"');

const normalise = (answer: string) => straightQuotes(answer).toLowerCase().trim();
export const sameText = (a: string, b: string): boolean => normalise(a) === normalise(b);

const parts = (answer: string) => normalise(answer).split(',').map((part) => part.trim());

function result(right: number, total: number, wrong: number, partialCredit: boolean): CheckResult {
  const share = Math.max(0, right - wrong) / total;
  return {
    isCorrect: share === 1,
    credit: partialCredit || share === 1 ? share : 0,
    correctCount: right,
    totalCount: total,
  };
}

function checkInOrder(q: Checkable, given: string): CheckResult {
  const expected = parts(q.correct_answer);
  const actual = parts(given);
  const right = expected.filter((part, i) => actual[i] === part).length;
  return result(right, expected.length, 0, q.partial_credit);
}

function checkLines(q: Checkable, given: string): CheckResult {
  const expected = new Set(parts(q.correct_answer));
  const actual = [...new Set(parts(given))].filter((line) => line !== '');
  const right = actual.filter((line) => expected.has(line)).length;
  return result(right, expected.size, actual.length - right, q.partial_credit);
}

export function checkAnswer(q: Checkable, given: string): CheckResult {
  switch (q.type) {
    case 'code':
    case 'dragdrop':
    case 'matching':
    case 'multiblanks':
      return checkInOrder(q, given);
    case 'spoterror':
      return checkLines(q, given);
    case 'mcq':
    case 'truefalse':
    case 'outputpredict':
    case 'visualmatch':
      return result(sameText(given, q.correct_answer) ? 1 : 0, 1, 0, false);
  }
}
