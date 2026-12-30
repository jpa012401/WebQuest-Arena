import type { Question } from '../contracts/question.ts';

/** What a student may see before answering. Built field by field, so a new secret field can't slip in. */
export type PublicQuestion = Pick<
  Question,
  | 'id'
  | 'realm'
  | 'type'
  | 'difficulty'
  | 'question'
  | 'code_snippet'
  | 'options'
  | 'left_items'
  | 'right_items'
  | 'xp_value'
  | 'hint_penalty'
  | 'multi_select'
> & {
  removed_options: string[];
  error_count: number | null;
  blank_count: number | null;
  /** The one accepted leak: this styling has to be shown, and it is the answer. */
  target_css: string | null;
};

/** Positions into the original lists. Null means the original order. */
export type OptionOrder = { options: number[] | null; right_items: number[] | null };

function shuffled<T>(list: readonly T[], random: () => number): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

const shuffledPositions = (list: string[] | null, random: () => number) =>
  list && shuffled([...list.keys()], random);

const inOrder = (list: string[] | null, order: number[] | null) => (list && order ? order.map((i) => list[i]) : list);

export const makeOrder = (q: Question, random: () => number): OptionOrder => ({
  options: q.type === 'dragdrop' ? shuffledPositions(q.options, random) : null,
  right_items: q.type === 'matching' ? shuffledPositions(q.right_items, random) : null,
});

export const wrongOptionsToRemove = (q: Question, random: () => number): string[] =>
  shuffled((q.options ?? []).filter((option) => option !== q.correct_answer), random).slice(0, 2);

export function toPublicQuestion(q: Question, order: OptionOrder, removed: string[]): PublicQuestion {
  const parts = q.correct_answer.split(',').length;
  return {
    id: q.id,
    realm: q.realm,
    type: q.type,
    difficulty: q.difficulty,
    question: q.question,
    code_snippet: q.code_snippet,
    options: inOrder(q.options, order.options),
    left_items: q.left_items,
    right_items: inOrder(q.right_items, order.right_items),
    xp_value: q.xp_value,
    hint_penalty: q.hint_penalty,
    multi_select: q.multi_select,
    removed_options: removed,
    error_count: q.type === 'spoterror' ? parts : null,
    blank_count: q.type === 'multiblanks' ? parts : null,
    target_css: q.type === 'visualmatch' ? q.correct_answer : null,
  };
}
