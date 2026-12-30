import type { Database } from 'better-sqlite3';
import type {
  AnswerStats,
  CommonError,
  PlayerStats,
  QuestionStats,
  RealmStats,
  SessionStats,
} from '../../shared/contracts/api.ts';
import type { HostView } from '../../shared/contracts/game.ts';
import { BADGES, type BadgeId } from '../../shared/rules/badges.ts';
import type { RealmId } from '../../shared/rules/constants.ts';

type Counts = { total: number; correct: number; avgTimeMs: number | null };
type PlayerCounts = Pick<SessionStats, 'totalPlayers' | 'finishedPlayers'> & Record<'avgXp' | 'maxXp' | 'minXp', number | null>;

const COUNTS = `count(*) AS total, count(CASE WHEN a.outcome = 'correct' THEN 1 END) AS correct,
  avg(a.time_taken_ms) AS avgTimeMs`;
// Everything counts finished questions only, and reads the session's own copy of its questions.
const FINISHED = `FROM attempts a
  JOIN session_questions q ON q.id = a.session_question_id
  WHERE q.session_id = ? AND a.closed_at IS NOT NULL`;

const percent = (part: number, total: number) => (total === 0 ? 0 : Math.round((100 * part) / total));
const toStats = ({ total, correct, avgTimeMs }: Counts): AnswerStats => ({
  totalAnswers: total,
  correctAnswers: correct,
  accuracyPct: percent(correct, total),
  avgTimeMs: Math.round(avgTimeMs ?? 0),
});
const NO_ANSWERS: Counts = { total: 0, correct: 0, avgTimeMs: null };

export function analyticsRepo(db: Database) {
  const playerCounts = db.prepare<[string], PlayerCounts>(`
    SELECT count(*) AS totalPlayers, count(CASE WHEN status = 'finished' THEN 1 END) AS finishedPlayers,
      avg(xp) AS avgXp, max(xp) AS maxXp, min(xp) AS minXp
    FROM players WHERE session_id = ?`);
  const answerCounts = db.prepare<[string], Counts>(`SELECT ${COUNTS} ${FINISHED}`);
  const byRealm = db.prepare<[string], Counts & { realm: RealmId }>(
    `SELECT q.realm, ${COUNTS} ${FINISHED} GROUP BY q.realm ORDER BY q.realm`,
  );
  const byPlayer = db.prepare<[string], Counts & { playerId: string }>(
    `SELECT a.player_id AS playerId, ${COUNTS} ${FINISHED} GROUP BY a.player_id`,
  );
  const byQuestion = db.prepare<[string], Counts & Pick<QuestionStats, 'questionId' | 'realm' | 'question' | 'type'>>(`
    SELECT q.id AS questionId, q.realm, q.data ->> 'question' AS question, q.data ->> 'type' AS type, ${COUNTS}
    ${FINISHED} GROUP BY q.id ORDER BY 1.0 * correct / total, q.position`);
  const errors = db.prepare<[string, number], CommonError>(`
    SELECT q.id AS questionId, q.realm, q.data ->> 'question' AS question,
      q.data ->> 'correct_answer' AS correctAnswer, count(*) AS count,
      CASE WHEN a.outcome = 'skipped' THEN 'Skipped' WHEN trim(a.answer) = '' THEN 'No answer' ELSE a.answer END AS given
    ${FINISHED} AND a.outcome <> 'correct'
    GROUP BY q.id, given COLLATE NOCASE ORDER BY count DESC, count(*) OVER (PARTITION BY q.id) DESC, q.position
    LIMIT ?`);
  const badges = db.prepare<[string], { playerId: string; badgeId: BadgeId }>(`
    SELECT b.player_id AS playerId, b.badge_id AS badgeId FROM player_badges b
    JOIN players p ON p.id = b.player_id WHERE p.session_id = ?`);
  const answers = db.prepare(`
    SELECT p.nickname, q.realm, q.data ->> 'question' AS question, q.data ->> 'correct_answer' AS correctAnswer,
      a.answer AS given, a.outcome, a.xp_earned AS xpEarned, a.time_taken_ms AS timeTakenMs,
      a.hint_text IS NOT NULL AS hintUsed, a.powerups
    FROM attempts a JOIN session_questions q ON q.id = a.session_question_id JOIN players p ON p.id = a.player_id
    WHERE q.session_id = ? AND a.closed_at IS NOT NULL ORDER BY p.joined_at, p.rowid, a.position`);

  return {
    stats(code: string): SessionStats {
      const p = playerCounts.get(code);
      return {
        ...toStats(answerCounts.get(code) ?? NO_ANSWERS),
        totalPlayers: p?.totalPlayers ?? 0,
        finishedPlayers: p?.finishedPlayers ?? 0,
        avgXp: Math.round(p?.avgXp ?? 0),
        maxXp: p?.maxXp ?? 0,
        minXp: p?.minXp ?? 0,
      };
    },
    realms: (code: string): RealmStats[] => byRealm.all(code).map((row) => ({ realm: row.realm, ...toStats(row) })),
    questions: (code: string): QuestionStats[] =>
      byQuestion.all(code).map(({ total, avgTimeMs, ...row }) => ({
        ...row,
        attempts: total,
        accuracyPct: percent(row.correct, total),
        avgTimeMs: Math.round(avgTimeMs ?? 0),
      })),
    /** Adds times and badges to the players of a host view, which are already in rank order. */
    players(code: string, players: HostView['players']): PlayerStats[] {
      const counts = new Map(byPlayer.all(code).map((row) => [row.playerId, row]));
      const earned = badges.all(code);
      return players.map(({ connected: _connected, ...player }, i) => {
        const { accuracyPct, avgTimeMs } = toStats(counts.get(player.id) ?? NO_ANSWERS);
        const ids = earned.filter((b) => b.playerId === player.id).map((b) => b.badgeId);
        return { ...player, rank: i + 1, accuracyPct, avgTimeMs, badges: BADGES.filter((b) => ids.includes(b.id)) };
      });
    },
    commonErrors: (code: string, limit: number): CommonError[] => errors.all(code, limit),
    answers: (code: string): unknown[] => answers.all(code),
  };
}
