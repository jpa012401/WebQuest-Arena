import { z } from 'zod';
import type { Badge } from '../rules/badges.ts';
import type { QuestionType, RealmId } from '../rules/constants.ts';
import type { ErrorCode, HostPlayer, LeaderboardEntry, Session } from './game.ts';
import { MAX_IMPORT, type Question } from './question.ts';

export type ApiError = { error: { code: ErrorCode; message: string } };

export const loginSchema = z.object({ pin: z.string().trim().min(1, 'Enter the PIN.').max(100) });
export type HostMe = { isHost: false } | { isHost: true; addresses: string[] };

export const joinSchema = z.object({
  code: z.string().max(20),
  nickname: z.string('Enter a nickname.').max(200),
  avatar: z.string('Choose an avatar.').min(1, 'Choose an avatar.').max(16),
  replaceToken: z.string().max(100).optional(),
});
export type JoinRequest = z.input<typeof joinSchema>;

export type SavedQuestion = { question: Question; warnings: string[] };

export const importSchema = z.object({
  questions: z
    .array(z.unknown(), 'The file must hold a list of questions.')
    .min(1, 'The file has no questions.')
    .max(MAX_IMPORT, `A file can have up to ${MAX_IMPORT} questions.`),
  skipInvalid: z.boolean().default(false),
});
/** `index` counts from 0, in file order. */
export type InvalidQuestion = { index: number; errors: string[] };
export type ImportResult = { imported: number; skipped: number; invalid: InvalidQuestion[] };
export type ImportRefused = ApiError & { invalid: InvalidQuestion[] };

export type AnswerStats = { totalAnswers: number; correctAnswers: number; accuracyPct: number; avgTimeMs: number };
export type SessionStats = AnswerStats & {
  totalPlayers: number;
  finishedPlayers: number;
  avgXp: number;
  maxXp: number;
  minXp: number;
};
export type RealmStats = AnswerStats & { realm: RealmId };
export type SessionOverview = {
  session: Session;
  stats: SessionStats;
  realms: RealmStats[];
  topPlayers: LeaderboardEntry[];
};
export type QuestionStats = {
  questionId: number;
  realm: RealmId;
  question: string;
  type: QuestionType;
  attempts: number;
  correct: number;
  accuracyPct: number;
  avgTimeMs: number;
};
export type PlayerStats = Omit<HostPlayer, 'connected'> & {
  rank: number;
  accuracyPct: number;
  avgTimeMs: number;
  badges: Badge[];
};
export type CommonError = {
  questionId: number;
  realm: RealmId;
  question: string;
  correctAnswer: string;
  given: string;
  count: number;
};
