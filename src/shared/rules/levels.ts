import { LEVEL_THRESHOLDS, LEVEL_TITLES } from './constants.ts';

export type Level = { level: number; title: string; xpIntoLevel: number; xpForLevel: number; xpToNext: number };

export function levelFor(xp: number): Level {
  const index = Math.max(0, LEVEL_THRESHOLDS.filter((threshold) => xp >= threshold).length - 1);
  const start = LEVEL_THRESHOLDS[index];
  const next = LEVEL_THRESHOLDS[Math.min(index + 1, LEVEL_THRESHOLDS.length - 1)];
  return {
    level: index + 1,
    title: LEVEL_TITLES[index],
    xpIntoLevel: xp - start,
    xpForLevel: next - start,
    xpToNext: Math.max(0, next - xp),
  };
}
