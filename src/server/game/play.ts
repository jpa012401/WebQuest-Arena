import type { Database } from 'better-sqlite3';
import {
  MAX_ANSWER,
  type AnswerResult,
  type HintReply,
  type LobbyPlayer,
  type PlayerStatus,
  type PlayState,
  type PowerupReply,
  type Review,
  type SessionSettings,
} from '../../shared/contracts/game.ts';
import type { NewQuestion, Question } from '../../shared/contracts/question.ts';
import { BADGES, earnedBadges, type AttemptSummary, type Badge, type BadgeId, type Outcome } from '../../shared/rules/badges.ts';
import { checkAnswer } from '../../shared/rules/checkAnswer.ts';
import { POWERUP_COSTS, REALM_BONUS_XP, TIME_FREEZE_MS, type PowerupType, type RealmId } from '../../shared/rules/constants.ts';
import { hintFor } from '../../shared/rules/hints.ts';
import { makeOrder, toPublicQuestion, wrongOptionsToRemove, type OptionOrder } from '../../shared/rules/publicQuestion.ts';
import { scoreAnswer, type Score } from '../../shared/rules/scoring.ts';
import type { SessionStatus } from '../../shared/rules/session.ts';
import { deadlineOf, isExpired, limitFor, timeTakenMs, type Clock } from '../../shared/rules/timing.ts';
import { GameError } from './errors.ts';

export type Deps = { now: () => number; random: () => number };

type ClockRow = Clock & { id: number };
type PlayerRow = LobbyPlayer & {
  xp: number;
  streak: number;
  status: PlayerStatus;
  code: string;
  sessionName: string;
  sessionStatus: SessionStatus;
  settings: string;
};
type AttemptRow = ClockRow & {
  questionId: number;
  position: number;
  realm: RealmId;
  data: string;
  optionOrder: string;
  hintText: string | null;
  powerups: string;
  removedOptions: string;
  outcome: Outcome | null;
  timeTakenMs: number | null;
  result: string | null;
};
type Attempt = Omit<AttemptRow, 'data' | 'optionOrder' | 'powerups' | 'removedOptions' | 'result'> & {
  question: Question;
  optionOrder: OptionOrder;
  powerups: PowerupType[];
  removedOptions: string[];
  result: AnswerResult | null;
};
type Context = {
  player: PlayerRow;
  settings: SessionSettings;
  questions: { id: number; realm: RealmId }[];
  /** In play order. Only the last one can be open. */
  attempts: Attempt[];
};

const NOTHING: Score = { xp: 0, speedBonus: 0, multiplier: 1, streak: 0 };
const badgesWithIds = (ids: BadgeId[]): Badge[] => BADGES.filter((b) => ids.includes(b.id));
const totalTime = (attempts: Attempt[]) => attempts.reduce((sum, a) => sum + (a.timeTakenMs ?? 0), 0);

function toAttempt(row: AttemptRow): Attempt {
  const { data, ...rest } = row;
  return {
    ...rest,
    question: { ...(JSON.parse(data) as NewQuestion), id: row.questionId },
    optionOrder: JSON.parse(row.optionOrder) as OptionOrder,
    powerups: JSON.parse(row.powerups) as PowerupType[],
    removedOptions: JSON.parse(row.removedOptions) as string[],
    result: row.result === null ? null : (JSON.parse(row.result) as AnswerResult),
  };
}

function requireActive({ player }: Context) {
  switch (player.sessionStatus) {
    case 'waiting':
      throw new GameError('NOT_ACTIVE', "The game hasn't started yet.");
    case 'paused':
      throw new GameError('SESSION_PAUSED', 'The game is paused.');
    case 'completed':
      throw new GameError('SESSION_ENDED', 'This session has ended.');
    case 'active':
  }
}

export function createPlay(db: Database, deps: Deps) {
  const CLOCK = `a.id, a.opened_at AS openedAt, a.paused_ms AS pausedMs, a.paused_at AS pausedAt,
    a.limit_ms AS limitMs, a.freeze_ms AS freezeMs`;
  const openClocks = db.prepare<[string], ClockRow & { playerId: string }>(`
    SELECT ${CLOCK}, a.player_id AS playerId FROM attempts a JOIN players p ON p.id = a.player_id
    WHERE p.session_id = ? AND a.closed_at IS NULL`);
  const saveClock = db.prepare<[ClockRow]>(`
    UPDATE attempts SET opened_at = :openedAt, paused_ms = :pausedMs, paused_at = :pausedAt, freeze_ms = :freezeMs
    WHERE id = :id`);

  const playerRow = db.prepare<[string], PlayerRow>(`
    SELECT p.id, p.nickname, p.avatar, p.xp, p.streak, p.status, s.id AS code, s.name AS sessionName,
      s.status AS sessionStatus, s.settings
    FROM players p JOIN sessions s ON s.id = p.session_id WHERE p.id = ?`);
  const savePlayer = db.prepare<[Pick<PlayerRow, 'id' | 'xp' | 'streak' | 'status'> & { finishedAt: number | null }]>(
    'UPDATE players SET xp = :xp, streak = :streak, status = :status, finished_at = :finishedAt WHERE id = :id',
  );
  const spendXp = db.prepare('UPDATE players SET xp = xp - ? WHERE id = ?');
  const questionList = db.prepare<[string], { id: number; realm: RealmId }>(
    'SELECT id, realm FROM session_questions WHERE session_id = ? ORDER BY position',
  );
  const countInBank = db
    .prepare<[string], number>('SELECT count(*) FROM questions WHERE realm IN (SELECT value FROM json_each(?))')
    .pluck();
  const questionData = db.prepare<[number], string>('SELECT data FROM session_questions WHERE id = ?').pluck();

  const attemptRows = db.prepare<[string], AttemptRow>(`
    SELECT ${CLOCK}, q.id AS questionId, a.position, q.realm, q.data, a.option_order AS optionOrder,
      a.hint_text AS hintText, a.powerups, a.removed_options AS removedOptions, a.outcome,
      a.time_taken_ms AS timeTakenMs, a.result
    FROM attempts a JOIN session_questions q ON q.id = a.session_question_id
    WHERE a.player_id = ? ORDER BY a.position`);
  const insertAttempt = db.prepare(`
    INSERT INTO attempts (player_id, session_question_id, position, opened_at, limit_ms, option_order)
    VALUES (?, ?, ?, ?, ?, ?)`);
  const discardAttempt = db.prepare('DELETE FROM attempts WHERE id = ?');
  const saveHint = db.prepare('UPDATE attempts SET hint_text = ? WHERE id = ?');
  const savePowerups = db.prepare(
    'UPDATE attempts SET powerups = ?, removed_options = ?, freeze_ms = ? WHERE id = ?',
  );
  const saveOutcome = db.prepare(`
    UPDATE attempts SET closed_at = ?, answer = ?, outcome = ?, xp_earned = ?, time_taken_ms = ? WHERE id = ?`);
  const saveResult = db.prepare('UPDATE attempts SET result = ? WHERE id = ?');

  const badgeIds = db.prepare<[string], BadgeId>('SELECT badge_id FROM player_badges WHERE player_id = ?').pluck();
  const insertBadge = db.prepare('INSERT INTO player_badges (player_id, badge_id, earned_at) VALUES (?, ?, ?)');

  function load(playerId: string): Context {
    const player = playerRow.get(playerId);
    if (!player) throw new GameError('NOT_FOUND', 'That player is no longer here.');
    return {
      player,
      settings: JSON.parse(player.settings) as SessionSettings,
      questions: questionList.all(player.code),
      attempts: attemptRows.all(playerId).map(toAttempt),
    };
  }

  const openAttempt = (c: Context) => c.attempts.find((a) => a.outcome === null);

  /** Saves every badge earned since the last look, and returns them. */
  function award(playerId: string): Badge[] {
    const { questions, attempts } = load(playerId);
    const realmTotals: Partial<Record<RealmId, number>> = {};
    for (const { realm } of questions) realmTotals[realm] = (realmTotals[realm] ?? 0) + 1;
    const had = badgeIds.all(playerId);
    const summaries = attempts.map(
      (a): AttemptSummary => ({
        realm: a.realm,
        outcome: a.outcome,
        timeTakenMs: a.timeTakenMs ?? 0,
        hintUsed: a.hintText !== null,
        powerups: a.powerups,
      }),
    );
    const fresh = earnedBadges({ attempts: summaries, realmTotals }).filter((id) => !had.includes(id));
    for (const id of fresh) insertBadge.run(playerId, id, deps.now());
    return badgesWithIds(fresh);
  }

  /** Records the outcome with its XP, streak, bonus and badges. `forced` closes without checking the answer. */
  function close(playerId: string, given: string, forced?: 'skipped' | 'timeout'): AnswerResult {
    const { player, settings, questions, attempts } = load(playerId);
    const attempt = attempts[attempts.length - 1];
    const q = attempt.question;
    const now = deps.now();
    const timeMs = timeTakenMs(attempt, now);
    const check = checkAnswer(q, given);
    const hintPenaltyPct = attempt.hintText === null ? 0 : q.hint_penalty;
    const outcome: Outcome = forced ?? (check.isCorrect ? 'correct' : check.credit > 0 ? 'partial' : 'wrong');
    const score = forced
      ? NOTHING
      : scoreAnswer({
          baseXp: q.xp_value,
          check,
          timeTakenMs: timeMs,
          speedLimitSec: limitFor(settings.timeLimit, q.time_limit) ?? q.time_limit,
          streak: player.streak,
          hintPenaltyPct,
        });

    const next = questions.at(attempt.position + 1);
    const realmDone = next?.realm !== q.realm;
    const totalXp = player.xp + score.xp + (realmDone ? REALM_BONUS_XP : 0);
    saveOutcome.run(now, given, outcome, score.xp, timeMs, attempt.id);
    savePlayer.run({
      id: playerId,
      xp: totalXp,
      streak: score.streak,
      status: next ? 'playing' : 'finished',
      finishedAt: next ? null : now,
    });
    const newBadges = award(playerId);

    const closed = attempts.map((a) => (a === attempt ? { ...a, outcome, timeTakenMs: timeMs } : a));
    const inRealm = closed.filter((a) => a.realm === q.realm);
    const right = inRealm.filter((a) => a.outcome === 'correct').length;
    const result: AnswerResult = {
      questionId: q.id,
      outcome,
      given,
      correctAnswer: q.correct_answer,
      explanation: q.explanation,
      xpEarned: score.xp,
      speedBonus: score.speedBonus,
      multiplier: score.multiplier,
      hintPenaltyPct,
      correctCount: check.correctCount,
      totalCount: check.totalCount,
      totalXp,
      streak: score.streak,
      newBadges,
      realmComplete: realmDone
        ? {
            realm: q.realm,
            scorePct: Math.round((100 * right) / inRealm.length),
            timeMs: totalTime(inRealm),
            bonusXp: REALM_BONUS_XP,
            nextRealm: next?.realm ?? null,
          }
        : null,
      questComplete: next
        ? null
        : { totalXp, timeMs: totalTime(closed), badges: badgesWithIds(badgeIds.all(playerId)) },
    };
    saveResult.run(JSON.stringify(result), attempt.id);
    return result;
  }

  /** Every request starts here, so a question whose time ran out is closed before anything else happens. */
  function settle(playerId: string): Context & { timedOut: boolean } {
    const c = load(playerId);
    const open = openAttempt(c);
    if (!open || !isExpired(open, deps.now())) return { ...c, timedOut: false };
    close(playerId, '', 'timeout');
    return { ...load(playerId), timedOut: true };
  }

  /** The open question, which has to be the one the student means. */
  function requireOpen(c: Context, questionId: number): Attempt {
    requireActive(c);
    const open = openAttempt(c);
    if (open?.questionId !== questionId) throw new GameError('NOT_ALLOWED', 'That question is not open.');
    return open;
  }

  function stateOf(c: Context): PlayState {
    const { player, settings, questions, attempts } = c;
    const last = attempts.at(-1);
    const open = openAttempt(c);
    const paused = player.sessionStatus === 'paused';
    const index = last?.position ?? 0;
    const realm = questions.at(index)?.realm ?? settings.enabledRealms[0];
    // The questions are copied at the start, so a lobby counts the bank.
    const waiting = player.sessionStatus === 'waiting';
    const total = waiting ? (countInBank.get(JSON.stringify(settings.enabledRealms)) ?? 0) : questions.length;
    const phase = (): PlayState['phase'] => {
      if (waiting) return 'lobby';
      if (player.sessionStatus === 'completed') return 'ended';
      if (player.status === 'finished') return 'finished';
      if (open) return 'question';
      return last ? 'result' : 'ready';
    };
    return {
      phase: phase(),
      paused,
      serverNow: deps.now(),
      session: {
        code: player.code,
        name: player.sessionName,
        realms: settings.enabledRealms,
        showLeaderboard: settings.showLeaderboard,
      },
      player: {
        id: player.id,
        nickname: player.nickname,
        avatar: player.avatar,
        xp: player.xp,
        streak: player.streak,
      },
      progress: {
        realm,
        inRealm: questions.slice(0, index + 1).filter((q) => q.realm === realm).length,
        realmTotal: questions.filter((q) => q.realm === realm).length,
        overall: attempts.filter((a) => a.outcome !== null).length,
        total,
      },
      question:
        open && !paused
          ? {
              ...toPublicQuestion(open.question, open.optionOrder, open.removedOptions),
              deadline: deadlineOf(open),
              limitMs: open.limitMs,
              hint: open.hintText,
              powerups: open.powerups,
            }
          : null,
      result: open ? null : (last?.result ?? null),
    };
  }

  function requireUsable(type: PowerupType, { question, limitMs }: Attempt, xp: number) {
    if (type === 'timeFreeze' && limitMs === null) {
      throw new GameError('UNAVAILABLE', 'There is no time limit to freeze.');
    }
    if (type === 'fiftyFifty' && !['mcq', 'outputpredict', 'visualmatch'].includes(question.type)) {
      throw new GameError('UNAVAILABLE', "50/50 doesn't work on this type of question.");
    }
    if (xp < POWERUP_COSTS[type]) {
      throw new GameError('NOT_ENOUGH_XP', `You need ${POWERUP_COSTS[type]} XP for that.`);
    }
  }

  return {
    /** Applies one clock change to every open question of a session. */
    changeClocks: (code: string, change: (clock: Clock) => Clock): void => {
      for (const row of openClocks.all(code)) {
        saveClock.run({ ...change(row), id: row.id });
      }
    },

    /** When a session ends, a question still in time is dropped, and one that ran out is a timeout. */
    closeAll: (code: string): void => {
      for (const row of openClocks.all(code)) {
        if (isExpired(row, deps.now())) close(row.playerId, '', 'timeout');
        else discardAttempt.run(row.id);
      }
    },

    playState: db.transaction((playerId: string): PlayState => stateOf(settle(playerId))),

    openNext: db.transaction((playerId: string): PlayState => {
      const c = settle(playerId);
      requireActive(c);
      // The student has not seen the "time's up" result yet, so that comes before the next question.
      if (c.timedOut || openAttempt(c) || c.player.status === 'finished') return stateOf(c);
      const position = c.attempts.length;
      const { id } = c.questions[position];
      const q: Question = { ...(JSON.parse(questionData.get(id) ?? '') as NewQuestion), id };
      const limitSec = limitFor(c.settings.timeLimit, q.time_limit);
      const order = JSON.stringify(makeOrder(q, deps.random));
      insertAttempt.run(playerId, id, position, deps.now(), limitSec === null ? null : limitSec * 1000, order);
      return stateOf(load(playerId));
    }),

    submit: db.transaction((playerId: string, questionId: number, answer: string): AnswerResult => {
      if (answer.length > MAX_ANSWER) throw new GameError('INVALID_INPUT', 'That answer is too long.');
      const c = settle(playerId);
      const saved = c.attempts.find((a) => a.questionId === questionId)?.result;
      if (saved && c.player.sessionStatus !== 'completed') return saved;
      requireOpen(c, questionId);
      return close(playerId, answer);
    }),

    useHint: db.transaction((playerId: string, questionId: number): HintReply => {
      const open = requireOpen(settle(playerId), questionId);
      const penaltyPct = open.question.hint_penalty;
      if (open.hintText !== null) return { text: open.hintText, penaltyPct, newBadges: [] };
      const text = hintFor(open.question, deps.random);
      saveHint.run(text, open.id);
      return { text, penaltyPct, newBadges: award(playerId) };
    }),

    usePowerup: db.transaction((playerId: string, questionId: number, type: PowerupType): PowerupReply => {
      const c = settle(playerId);
      const skipped = c.attempts.find((a) => a.questionId === questionId && a.outcome === 'skipped')?.result;
      if (type === 'skip' && skipped && c.player.sessionStatus !== 'completed') {
        const { totalXp, newBadges } = skipped;
        return { xp: totalXp, removedOptions: [], deadline: null, result: skipped, newBadges };
      }
      const open = requireOpen(c, questionId);
      const { xp } = c.player;
      if (open.powerups.includes(type)) {
        return { xp, removedOptions: open.removedOptions, deadline: deadlineOf(open), result: null, newBadges: [] };
      }
      requireUsable(type, open, xp);

      spendXp.run(POWERUP_COSTS[type], playerId);
      const removedOptions =
        type === 'fiftyFifty' ? wrongOptionsToRemove(open.question, deps.random) : open.removedOptions;
      const freezeMs = open.freezeMs + (type === 'timeFreeze' ? TIME_FREEZE_MS : 0);
      const powerups = JSON.stringify([...open.powerups, type]);
      savePowerups.run(powerups, JSON.stringify(removedOptions), freezeMs, open.id);
      if (type === 'skip') {
        const result = close(playerId, '', 'skipped');
        return { xp: result.totalXp, removedOptions: [], deadline: null, result, newBadges: result.newBadges };
      }
      return {
        xp: xp - POWERUP_COSTS[type],
        removedOptions,
        deadline: deadlineOf({ ...open, freezeMs }),
        result: null,
        newBadges: award(playerId),
      };
    }),

    /** One student's own finished questions, with the answers. */
    review: db.transaction((playerId: string): Review => {
      const { player, attempts } = settle(playerId);
      return {
        player: {
          nickname: player.nickname,
          avatar: player.avatar,
          totalXp: player.xp,
          badges: badgesWithIds(badgeIds.all(playerId)),
        },
        session: { code: player.code, name: player.sessionName },
        answers: attempts.flatMap((a) =>
          a.result ? [{ ...a.result, question: a.question, timeTakenMs: a.timeTakenMs ?? 0 }] : [],
        ),
      };
    }),
  };
}
