import type { PublicQuestion } from '../../../shared/rules/publicQuestion.ts';

export type QuestionProps = {
  question: PublicQuestion;
  /** The exact text the server checks. Answers with several parts are joined with commas. */
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
  /** The correct answer once the student has answered, which turns the marks on. */
  correct: string | null;
};

/** Ordering starts as an answer already: the order shown. */
export const initialValue = (q: PublicQuestion): string => (q.type === 'dragdrop' ? (q.options ?? []).join(',') : '');

export const hasAnswer = (q: PublicQuestion, value: string): boolean =>
  (q.type === 'matching' || q.type === 'multiblanks' ? value.replace(/,/g, '') : value).trim() !== '';

export const sameText = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase();

export const splitParts = (text: string, count: number): string[] => {
  const parts = text.split(',').map((part) => part.trim());
  return Array.from({ length: count }, (_, i) => parts[i] ?? '');
};

/** Phones swap typed quotes for curly ones, which are wrong in code. */
export const straightQuotes = (text: string): string => text.replace(/[‘’‚‛]/g, "'").replace(/[“”„‟]/g, '"');

/** Stops a phone keyboard from "correcting" code. */
export const CODE_INPUT = {
  autoCapitalize: 'off',
  autoCorrect: 'off',
  autoComplete: 'off',
  spellCheck: false,
} as const;
