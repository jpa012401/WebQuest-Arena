import type { CheckResult } from './checkAnswer.ts';
import { COMBO_MULTIPLIERS, SPEED_BONUS_XP } from './constants.ts';

export type ScoreInput = {
  baseXp: number;
  check: CheckResult;
  timeTakenMs: number;
  speedLimitSec: number;
  /** The streak before this answer. */
  streak: number;
  hintPenaltyPct: number;
};
export type Score = { xp: number; speedBonus: number; multiplier: number; streak: number };

export const comboMultiplier = (streak: number): number =>
  COMBO_MULTIPLIERS[Math.min(streak, COMBO_MULTIPLIERS.length - 1)];

// Works on whole percentages, because 1 - 0.1 style fractions can round one XP away.
const afterHint = (xp: number, penaltyPct: number) => Math.floor((xp * (100 - penaltyPct)) / 100);

export function scoreAnswer(i: ScoreInput): Score {
  if (i.check.isCorrect) {
    const speedBonus = i.timeTakenMs < i.speedLimitSec * 500 ? SPEED_BONUS_XP : 0;
    const streak = i.streak + 1;
    const multiplier = comboMultiplier(streak);
    const xp = afterHint(Math.floor((i.baseXp + speedBonus) * multiplier), i.hintPenaltyPct);
    return { xp, speedBonus, multiplier, streak };
  }
  if (i.check.credit > 0) {
    const xp = Math.floor(i.baseXp * (0.25 + i.check.credit * 0.25));
    return { xp: afterHint(xp, i.hintPenaltyPct), speedBonus: 0, multiplier: 1, streak: i.streak };
  }
  return { xp: 0, speedBonus: 0, multiplier: 1, streak: 0 };
}
