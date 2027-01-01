export type RealmId = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
export type PowerupType = 'timeFreeze' | 'fiftyFifty' | 'skip';

export const ALL_REALMS: readonly RealmId[] = [1, 2, 3, 4, 5, 6, 7, 8, 9];

export const REALMS: Readonly<Record<RealmId, { name: string; icon: string; color: string; topic: string }>> = {
  1: { name: 'Foundation Village', icon: '🏠', color: '#22c55e', topic: 'HTML5 Basics' },
  2: { name: 'Style Sanctuary', icon: '🎨', color: '#3b82f6', topic: 'CSS3 Fundamentals' },
  3: { name: 'Box Kingdom', icon: '📦', color: '#a855f7', topic: 'Box Model & Layout' },
  4: { name: 'Wind Temple', icon: '🌀', color: '#eab308', topic: 'Tailwind CSS' },
  5: { name: 'Responsive Realm', icon: '📱', color: '#ef4444', topic: 'Responsiveness' },
  6: { name: 'Script Citadel', icon: '⚡', color: '#06b6d4', topic: 'JavaScript + DOM' },
  7: { name: 'Experience Peak', icon: '✨', color: '#f97316', topic: 'UX & SEO' },
  8: { name: "Architect's Keep", icon: '🏰', color: '#ec4899', topic: 'Architecture & Patterns' },
  9: { name: 'Shadow Vault', icon: '🔒', color: '#a3e635', topic: 'Web Security' },
};

export const QUESTION_TYPES = [
  'mcq',
  'truefalse',
  'code',
  'dragdrop',
  'spoterror',
  'outputpredict',
  'matching',
  'multiblanks',
  'visualmatch',
] as const;
export type QuestionType = (typeof QUESTION_TYPES)[number];

export const QUESTION_TYPE_LABELS: Readonly<Record<QuestionType, string>> = {
  mcq: 'Multiple Choice',
  truefalse: 'True/False',
  code: 'Code Completion',
  dragdrop: 'Ordering',
  spoterror: 'Spot the Error',
  outputpredict: 'Output Prediction',
  matching: 'Matching Pairs',
  multiblanks: 'Multi-Blanks',
  visualmatch: 'Visual Match',
};

export const DIFFICULTIES = [
  { level: 1, label: 'Easy', color: '#22c55e' },
  { level: 2, label: 'Medium', color: '#facc15' },
  { level: 3, label: 'Hard', color: '#ef4444' },
  { level: 4, label: 'Expert', color: '#a855f7' },
] as const;

/** The types with wrong options to remove. */
export const FIFTY_FIFTY_TYPES: readonly QuestionType[] = ['mcq', 'outputpredict', 'visualmatch'];
export const POWERUP_COSTS: Readonly<Record<PowerupType, number>> = { timeFreeze: 15, fiftyFifty: 20, skip: 10 };
export const TIME_FREEZE_MS = 10_000;

export const SPEED_BONUS_XP = 5;
export const REALM_BONUS_XP = 50;
/** Index is the streak. A streak of 6 or more uses the last value. */
export const COMBO_MULTIPLIERS: readonly number[] = [1, 1, 1.25, 1.5, 1.75, 2, 2.5];

/** Index 0 is level 1. */
export const LEVEL_THRESHOLDS: readonly number[] = [0, 100, 250, 450, 700, 1000, 1400, 1900, 2500, 3200];
export const LEVEL_TITLES: readonly string[] = [
  'Novice',
  'Apprentice',
  'Coder',
  'Developer',
  'Engineer',
  'Architect',
  'Master',
  'Grandmaster',
  'Legend',
  'Mythic',
];

/** Extra time for the network after a question's deadline. */
export const SUBMIT_GRACE_MS = 2_000;

export const MAX_NICKNAME = 20;
/** Stops one person with the room code from filling the host's view with made-up players. */
export const MAX_PLAYERS = 60;
export const MAX_ANSWER = 2000;
