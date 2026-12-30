import { z } from 'zod';
import { ALL_REALMS, QUESTION_TYPES } from '../rules/constants.ts';

export const MAX_IMPORT = 500;

const needText = {
  error: (issue: { input?: unknown }) => (issue.input === undefined ? 'is missing' : 'must be text'),
};
const whole = (min: number, max: number, unit = '') => {
  const message = `must be from ${min} to ${max}${unit}`;
  return z.int('must be a whole number').min(min, message).max(max, message);
};
const text = (max: number) => z.string(needText).trim().min(1, 'cannot be empty').max(max, `is over ${max} characters`);
const optionalText = (max: number) =>
  z
    .string(needText)
    .max(max, `is over ${max} characters`)
    .nullish()
    .transform((v) => (v?.trim() ? v : null));
const items = z.array(text(500)).nullish().transform((v) => (v?.length ? v : null));
/** Older files store true and false as 1 and 0. */
const flag = z
  .union([z.boolean(), z.literal(0), z.literal(1)])
  .nullish()
  .transform((v) => v === true || v === 1);

const fields = z.object({
  realm: z.literal(ALL_REALMS, `must be a number from 1 to ${ALL_REALMS.length}`),
  type: z.enum(QUESTION_TYPES, `must be one of ${QUESTION_TYPES.join(', ')}`),
  difficulty: whole(1, 4).default(1),
  question: text(1000),
  options: items,
  correct_answer: text(2000),
  explanation: optionalText(2000),
  code_snippet: optionalText(5000),
  xp_value: whole(1, 100).default(10),
  time_limit: whole(5, 300, ' seconds').default(30),
  left_items: items,
  right_items: items,
  partial_credit: flag,
  hint: optionalText(500),
  hint_penalty: whole(0, 100).default(25),
  multi_select: flag,
});

export type NewQuestion = z.output<typeof fields>;
export type Question = NewQuestion & { id: number };

export const splitAnswer = (answer: string): string[] => answer.split(',').map((part) => part.trim());
export const countBlanks = (code: string | null): number => code?.match(/_{3,}/g)?.length ?? 0;

type Report = (field: keyof NewQuestion, message: string) => void;

const sameItems = (a: string[], b: string[]) => [...a].sort().join('\n') === [...b].sort().join('\n');

const allDifferent = (list: string[]) => new Set(list.map((item) => item.toLowerCase())).size === list.length;

function checkOptions(q: NewQuestion, max: number, report: Report) {
  const options = q.options ?? [];
  if (options.length < 2 || options.length > max) report('options', `needs from 2 to ${max} options`);
  if (!allDifferent(options)) report('options', 'must all be different');
}

function checkChoice(q: NewQuestion, max: number, report: Report) {
  checkOptions(q, max, report);
  if (q.options && !q.options.includes(q.correct_answer)) report('correct_answer', 'must be one of the options');
}

// Answers with several parts are stored as one comma-separated text, so a comma inside a part
// could never be answered correctly.
function checkNoCommas(field: 'options' | 'right_items', list: string[] | null, report: Report) {
  if (list?.some((item) => item.includes(','))) report(field, "can't contain a comma, because commas separate the answers");
}

// Students type these into a box with one line.
function checkTyped(q: NewQuestion, report: Report) {
  if (q.correct_answer.includes('\n')) report('correct_answer', "can't contain a line break");
}

function checkSpotError(q: NewQuestion, report: Report) {
  const lines = q.code_snippet?.split('\n').length ?? 0;
  const parts = splitAnswer(q.correct_answer);
  if (!q.multi_select && parts.length > 1) report('correct_answer', 'has several lines, so turn on multi-select');
  if (new Set(parts).size !== parts.length) report('correct_answer', 'repeats a line number');
  for (const part of parts) {
    if (!/^[1-9]\d*$/.test(part) || Number(part) > lines) {
      report('correct_answer', `"${part}" is not a line number from 1 to ${lines}`);
    }
  }
}

function checkByType(q: NewQuestion, report: Report) {
  switch (q.type) {
    case 'mcq':
    case 'outputpredict':
      checkChoice(q, 6, report);
      break;
    case 'visualmatch':
      checkChoice(q, 4, report);
      break;
    case 'truefalse':
      if (!['true', 'false'].includes(q.correct_answer.toLowerCase())) report('correct_answer', 'must be True or False');
      break;
    case 'dragdrop':
      checkOptions(q, 10, report);
      checkNoCommas('options', q.options, report);
      if (!sameItems(splitAnswer(q.correct_answer), q.options ?? [])) {
        report('correct_answer', 'must list every option once, in the right order');
      }
      break;
    case 'matching': {
      const left = q.left_items ?? [];
      const right = q.right_items ?? [];
      if (left.length < 2 || left.length > 8) report('left_items', 'needs from 2 to 8 items');
      if (right.length !== left.length) report('right_items', 'must have as many items as left_items');
      if (!allDifferent(right)) report('right_items', 'must all be different');
      checkNoCommas('right_items', q.right_items, report);
      const parts = splitAnswer(q.correct_answer);
      if (parts.length !== left.length) report('correct_answer', `needs ${left.length} parts, one for each left item`);
      if (!sameItems(parts, right)) report('correct_answer', 'must use every right item once');
      break;
    }
    case 'multiblanks': {
      checkTyped(q, report);
      const blanks = countBlanks(q.code_snippet);
      const parts = splitAnswer(q.correct_answer).length;
      if (blanks < 2) report('code_snippet', 'needs at least 2 blanks, written as ______');
      if (parts !== blanks) {
        report('correct_answer', `has ${parts} parts for ${blanks} blanks (a blank's answer can't contain a comma)`);
      }
      break;
    }
    case 'spoterror':
      checkSpotError(q, report);
      break;
    case 'code':
      checkTyped(q, report);
      break;
  }
  if (['code', 'spoterror', 'outputpredict', 'multiblanks'].includes(q.type) && !q.code_snippet) {
    report('code_snippet', 'is needed for this type');
  }
}

function warningsFor(q: NewQuestion): string[] {
  const warnings: string[] = [];
  if (q.question.length < 10) warnings.push('question: is very short');
  if (q.type === 'code' && countBlanks(q.code_snippet) === 0) {
    warnings.push('code_snippet: has no blank, written as ______');
  }
  return warnings;
}

export const questionSchema = fields
  .transform((q) => (q.type === 'truefalse' ? { ...q, options: ['True', 'False'] } : q))
  .superRefine((q, ctx) => {
    checkByType(q, (field, message) => ctx.addIssue({ code: 'custom', path: [field], message }));
  });

export type Validation =
  | { ok: true; question: NewQuestion; warnings: string[] }
  | { ok: false; errors: string[] };

export function validateQuestion(input: unknown): Validation {
  const parsed = questionSchema.safeParse(input);
  if (parsed.success) return { ok: true, question: parsed.data, warnings: warningsFor(parsed.data) };
  return {
    ok: false,
    errors: parsed.error.issues.map((i) => (i.path.length ? `${i.path.join('.')}: ${i.message}` : i.message)),
  };
}
