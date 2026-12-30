import type { Question } from '../contracts/question.ts';

type Hintable = Pick<Question, 'type' | 'correct_answer' | 'hint' | 'left_items'>;

/** The written hint, or one worked out from the answer. `random` returns 0 up to 1. */
export function hintFor(q: Hintable, random: () => number): string {
  if (q.hint) return q.hint;
  const answer = q.correct_answer;
  const parts = answer.split(',').map((part) => part.trim());

  switch (q.type) {
    case 'mcq':
    case 'outputpredict':
    case 'visualmatch':
      return `The correct answer starts with "${answer.charAt(0).toUpperCase()}"`;
    case 'truefalse':
      return 'Think about the exact definition or rule being tested here.';
    case 'code':
      if (answer.includes('=')) return 'The answer involves an assignment or comparison operator.';
      if (answer.length <= 10) return `The answer is ${answer.length} character(s) long.`;
      return 'Check the syntax requirements for this type of statement.';
    case 'spoterror':
      if (parts.length === 1) return 'Focus on checking each line for syntax errors, missing attributes, or typos.';
      return `There are ${parts.length} errors to find. Check for common issues like typos, missing syntax, or incorrect attribute names.`;
    case 'matching': {
      const left = q.left_items ?? [];
      const i = Math.floor(random() * left.length);
      return `"${left[i]}" matches with "${parts[i]}"`;
    }
    case 'multiblanks':
      return `The first blank is "${parts[0].charAt(0)}..." (${parts[0].length} characters)`;
    case 'dragdrop':
      return `The first item in the correct order starts with "${parts[0].charAt(0).toUpperCase()}..."`;
  }
}
