import { z } from 'zod';
import type { SessionStatus } from '../rules/session.ts';
import type {
  AnswerResult,
  ErrorCode,
  HintReply,
  HostView,
  LeaderboardEntry,
  LobbyPlayer,
  PlayState,
  PowerupReply,
  RaceEntry,
  Session,
} from './game.ts';

export type Reply<T> = { ok: true; data: T } | { ok: false; error: { code: ErrorCode; message: string } };

const questionId = z.int();
const code = z.string().max(20);
const nothing = z.object({});

/** What a browser may ask, and the shape each request must have. */
export const REQUESTS = {
  'play:state': nothing,
  'play:next': nothing,
  // The game checks the length, so a long answer gets a message about answers.
  'play:answer': z.object({ questionId, answer: z.string() }),
  'play:hint': z.object({ questionId }),
  'play:powerup': z.object({ questionId, type: z.enum(['timeFreeze', 'fiftyFifty', 'skip']) }),
  'player:leave': nothing,
  'host:watch': z.object({ code }),
  'host:action': z.object({ code, action: z.enum(['start', 'pause', 'resume', 'end']) }),
  'host:kick': z.object({ code, playerId: z.string().max(100) }),
};
export type RequestName = keyof typeof REQUESTS;
export type RequestPayload<E extends RequestName> = z.output<(typeof REQUESTS)[E]>;

export type Replies = {
  'play:state': PlayState;
  'play:next': PlayState;
  'play:answer': AnswerResult;
  'play:hint': HintReply;
  'play:powerup': PowerupReply;
  'player:leave': null;
  'host:watch': HostView;
  'host:action': Session;
  'host:kick': null;
};

export type ClientEvents = {
  [E in RequestName]: (payload: RequestPayload<E>, reply: (reply: Reply<Replies[E]>) => void) => void;
};

export type ServerEvents = {
  'room:players': (message: { players: LobbyPlayer[] }) => void;
  'session:status': (message: { status: SessionStatus }) => void;
  /** Sent to students only when the host shows the leaderboard. */
  leaderboard: (message: { entries: LeaderboardEntry[] }) => void;
  race: (message: { entries: RaceEntry[] }) => void;
  /** The last message before the server closes the connection: removed by the host, or the session was deleted. */
  'player:removed': () => void;
  /** The last message: this browser started over as a new player. */
  'player:replaced': () => void;
  /** The last message: the game was opened in another tab. */
  'tab:superseded': () => void;
  'host:view': (view: HostView) => void;
};
