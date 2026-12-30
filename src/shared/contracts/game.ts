import { z } from 'zod';
import type { Badge, Outcome } from '../rules/badges.ts';
import { ALL_REALMS, type PowerupType, type RealmId } from '../rules/constants.ts';
import type { PublicQuestion } from '../rules/publicQuestion.ts';
import type { SessionStatus } from '../rules/session.ts';
import type { Question } from './question.ts';

export type ErrorCode =
  | 'NOT_FOUND'
  | 'INVALID_INPUT'
  | 'NICKNAME_TAKEN'
  | 'SESSION_ENDED'
  | 'SESSION_PAUSED'
  | 'NOT_ACTIVE'
  | 'NOT_ALLOWED'
  | 'NO_QUESTIONS'
  | 'NO_PLAYERS'
  | 'NOT_ENOUGH_XP'
  | 'UNAVAILABLE'
  | 'INVALID_TOKEN'
  | 'HOST_ONLY'
  | 'WRONG_PIN'
  | 'LOCKED'
  | 'INTERNAL';

export const MAX_NICKNAME = 20;
export const MAX_ANSWER = 2000;

export const newSessionSchema = z.object({
  name: z.string().trim().min(1, 'Give the session a name.').max(60, 'The name is over 60 characters.'),
  settings: z.object({
    enabledRealms: z
      .array(z.literal(ALL_REALMS))
      .min(1, 'Choose at least one realm.')
      .transform((realms) => ALL_REALMS.filter((realm) => realms.includes(realm))),
    timeLimit: z.union([z.literal('question'), z.literal([15, 30, 45, 60]), z.null()]),
    showLeaderboard: z.boolean(),
  }),
});
export type NewSession = z.output<typeof newSessionSchema>;
export type SessionSettings = NewSession['settings'];

export type Session = {
  code: string;
  name: string;
  status: SessionStatus;
  settings: SessionSettings;
  createdAt: number;
  startedAt: number | null;
  endedAt: number | null;
};
export type SessionSummary = Session & { playerCount: number };
export type PublicRoom = { code: string; name: string; status: SessionStatus; realms: RealmId[] };
export type JoinResult = { playerId: string; token: string; code: string; replacedPlayerId: string | null };

export type PlayerStatus = 'waiting' | 'playing' | 'finished';
export type LobbyPlayer = { id: string; nickname: string; avatar: string };
export type LeaderboardEntry = LobbyPlayer & { rank: number; xp: number };
/** `overall` counts finished questions. */
export type RaceEntry = LobbyPlayer & { realm: RealmId; overall: number; total: number; status: PlayerStatus };
export type HostPlayer = RaceEntry & { xp: number; correct: number; answered: number; connected: boolean };
export type HostView = {
  session: Session;
  players: HostPlayer[];
  leaderboard: LeaderboardEntry[];
  questionCount: number;
};

export type RealmComplete = {
  realm: RealmId;
  scorePct: number;
  timeMs: number;
  bonusXp: number;
  nextRealm: RealmId | null;
};
export type QuestComplete = { totalXp: number; timeMs: number; badges: Badge[] };

export type AnswerResult = {
  questionId: number;
  outcome: Outcome;
  given: string;
  correctAnswer: string;
  explanation: string | null;
  xpEarned: number;
  speedBonus: number;
  multiplier: number;
  hintPenaltyPct: number;
  correctCount: number;
  totalCount: number;
  totalXp: number;
  streak: number;
  newBadges: Badge[];
  realmComplete: RealmComplete | null;
  questComplete: QuestComplete | null;
};

export type OpenQuestion = PublicQuestion & {
  deadline: number | null;
  limitMs: number | null;
  hint: string | null;
  powerups: PowerupType[];
};

export type PlayState = {
  /** ready: nothing opened yet. result: answered, waiting for Next. ended: the host ended the session. */
  phase: 'lobby' | 'ready' | 'question' | 'result' | 'finished' | 'ended';
  paused: boolean;
  serverNow: number;
  session: { code: string; name: string; realms: RealmId[]; showLeaderboard: boolean };
  player: LobbyPlayer & { xp: number; streak: number };
  /** `inRealm` is the current question's number in its realm. `overall` counts finished questions. */
  progress: { realm: RealmId; inRealm: number; realmTotal: number; overall: number; total: number };
  /** Null while paused, so a pause is not extra reading time. */
  question: OpenQuestion | null;
  result: AnswerResult | null;
};

export type HintReply = { text: string; penaltyPct: number; newBadges: Badge[] };
export type PowerupReply = {
  xp: number;
  removedOptions: string[];
  deadline: number | null;
  /** Set by skip, which also closes the question. */
  result: AnswerResult | null;
  newBadges: Badge[];
};

export type Review = {
  player: { nickname: string; avatar: string; totalXp: number; badges: Badge[] };
  session: { code: string; name: string };
  answers: (AnswerResult & { question: Question; timeTakenMs: number })[];
};
