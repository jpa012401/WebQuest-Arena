import type { Review } from '../../../shared/contracts/game.ts';
import { ALL_REALMS, DIFFICULTIES, QUESTION_TYPES, type QuestionType, type RealmId } from '../../../shared/rules/constants.ts';
import type { ReviewAnswer } from './learning.ts';

/** A realm under this is a weak area. */
export const STRONG_PCT = 70;

const sum = (numbers: number[]) => numbers.reduce((a, b) => a + b, 0);

function tally(answers: ReviewAnswer[]) {
  const total = answers.length;
  const correct = answers.filter((a) => a.outcome === 'correct').length;
  return { total, correct, accuracy: total === 0 ? 0 : Math.round((100 * correct) / total) };
}

function withTime(answers: ReviewAnswer[]) {
  const avgTimeMs = answers.length === 0 ? 0 : sum(answers.map((a) => a.timeTakenMs)) / answers.length;
  return { ...tally(answers), avgTimeMs };
}

export type TypeStats = ReturnType<typeof withTime> & { type: QuestionType };

const typeStats = (answers: ReviewAnswer[]): TypeStats[] =>
  QUESTION_TYPES.map((type) => ({ type, ...withTime(answers.filter((a) => a.question.type === type)) })).filter(
    (stats) => stats.total > 0,
  );

function realmStats(realm: RealmId, answers: ReviewAnswer[]) {
  const times = answers.map((a) => a.timeTakenMs);
  return {
    realm,
    ...withTime(answers),
    xpEarned: sum(answers.map((a) => a.xpEarned)),
    fastestMs: Math.min(...times),
    slowestMs: Math.max(...times),
    byType: typeStats(answers),
    byDifficulty: DIFFICULTIES.map((d) => d.level)
      .map((difficulty) => ({ difficulty, ...tally(answers.filter((a) => a.question.difficulty === difficulty)) }))
      .filter((stats) => stats.total > 0),
  };
}
export type RealmStats = ReturnType<typeof realmStats>;

export function reviewStats({ answers }: Review) {
  const byRealm = ALL_REALMS.map((realm) => ({ realm, own: answers.filter((a) => a.question.realm === realm) }))
    .filter(({ own }) => own.length > 0)
    .map(({ realm, own }) => realmStats(realm, own));
  const all = withTime(answers);
  return {
    ...all,
    incorrect: all.total - all.correct,
    xpEarned: sum(answers.map((a) => a.xpEarned)),
    byRealm,
    byType: typeStats(answers),
    weakAreas: byRealm.filter((r) => r.accuracy < STRONG_PCT).sort((a, b) => a.accuracy - b.accuracy),
  };
}
export type ReviewStats = ReturnType<typeof reviewStats>;
