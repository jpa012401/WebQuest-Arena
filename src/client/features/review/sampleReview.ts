import type { Review } from '../../../shared/contracts/game.ts';
import type { Question } from '../../../shared/contracts/question.ts';

type Entry = Review['answers'][number];

function entry(id: number, question: Partial<Question>, over: Partial<Entry>): Entry {
  const q: Question = {
    id, realm: 1, type: 'mcq', difficulty: 1, question: `Question ${id}?`, options: ['p', 'b'], correct_answer: 'p',
    explanation: `Because ${id}.`, code_snippet: null, xp_value: 10, time_limit: 30, left_items: null, right_items: null,
    partial_credit: false, hint: null, hint_penalty: 25, multi_select: false, ...question,
  };
  return {
    questionId: id, outcome: 'correct', given: q.correct_answer, correctAnswer: q.correct_answer, explanation: q.explanation,
    xpEarned: 0, speedBonus: 0, multiplier: 1, hintPenaltyPct: 0, correctCount: 0, totalCount: 1, totalXp: 0, streak: 0,
    newBadges: [], realmComplete: null, questComplete: null, question: q, timeTakenMs: 0, ...over,
  };
}

/** Test data: two right, one partly right, one skipped, one out of time. */
export const sampleReview: Review = {
  player: { nickname: 'Ann', avatar: '🧙', totalXp: 78, badges: [] },
  session: { code: 'ABCDEF', name: 'Class 1' },
  answers: [
    entry(1, {}, { xpEarned: 10, timeTakenMs: 2000 }),
    entry(2, {}, { xpEarned: 15, timeTakenMs: 4000 }),
    entry(
      3,
      { type: 'dragdrop', difficulty: 3, options: ['x', 'y', 'z'], correct_answer: 'x,y,z', partial_credit: true },
      { outcome: 'partial', given: 'x,z,y', correctCount: 1, totalCount: 3, timeTakenMs: 9000 },
    ),
    entry(4, { realm: 2 }, { outcome: 'skipped', given: '', xpEarned: 3, timeTakenMs: 5000 }),
    entry(
      5,
      { realm: 2, type: 'code', options: null, code_snippet: 'a ______ b', correct_answer: '===' },
      { outcome: 'timeout', given: '', timeTakenMs: 10_000 },
    ),
  ],
};
