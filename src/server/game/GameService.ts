import type { Database } from 'better-sqlite3';
import { randomBytes, randomUUID } from 'node:crypto';
import type {
  HostView,
  JoinResult,
  LeaderboardEntry,
  LobbyPlayer,
  NewSession,
  PlayerStatus,
  PublicRoom,
  RaceEntry,
  Session,
  SessionSummary,
} from '../../shared/contracts/game.ts';
import { MAX_NICKNAME, MAX_PLAYERS, type RealmId } from '../../shared/rules/constants.ts';
import { nextStatus, type SessionAction } from '../../shared/rules/session.ts';
import { pauseClock, restartClock, resumeClock } from '../../shared/rules/timing.ts';
import { questionsRepo } from '../db/questionsRepo.ts';
import { GameError } from './errors.ts';
import { createPlay, type Deps } from './play.ts';

const CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const SESSION_COLUMNS = `s.id AS code, s.name, s.status, s.settings, s.created_at AS createdAt,
  s.started_at AS startedAt, s.ended_at AS endedAt`;

type SessionRow = Omit<Session, 'settings'> & { settings: string };
export type Player = LobbyPlayer & { code: string; status: PlayerStatus };
type StandingRow = LobbyPlayer & {
  xp: number;
  status: PlayerStatus;
  answered: number;
  correct: number;
  realm: RealmId | null;
};

const REFUSED: Record<SessionAction, string> = {
  start: 'This session has already started.',
  pause: 'Only a running session can be paused.',
  resume: 'Only a paused session can be resumed.',
  end: 'Only a started session can be ended.',
};

/** Every game action goes through here, each in one transaction. */
export function createGameService(db: Database, deps: Deps) {
  const bank = questionsRepo(db);
  const { changeClocks, closeAll, ...play } = createPlay(db, deps);

  const sessionByCode = db.prepare<[string], SessionRow>(`SELECT ${SESSION_COLUMNS} FROM sessions s WHERE s.id = ?`);
  const allSessions = db.prepare<[], SessionRow & { playerCount: number }>(`
    SELECT ${SESSION_COLUMNS}, (SELECT count(*) FROM players p WHERE p.session_id = s.id) AS playerCount
    FROM sessions s ORDER BY s.created_at DESC, s.rowid DESC`);
  const insertSession = db.prepare(
    `INSERT INTO sessions (id, name, status, settings, created_at) VALUES (?, ?, 'waiting', ?, ?)`,
  );
  const saveStatus = db.prepare<[Pick<Session, 'code' | 'status' | 'startedAt' | 'endedAt'>]>(
    'UPDATE sessions SET status = :status, started_at = :startedAt, ended_at = :endedAt WHERE id = :code',
  );
  const removeSession = db.prepare('DELETE FROM sessions WHERE id = ?');
  const copyQuestion = db.prepare(
    'INSERT INTO session_questions (session_id, position, realm, data) VALUES (?, ?, ?, ?)',
  );
  const countQuestions = db
    .prepare<[string], number>('SELECT count(*) FROM session_questions WHERE session_id = ?')
    .pluck();

  const playersIn = db.prepare<[string], LobbyPlayer>(
    'SELECT id, nickname, avatar FROM players WHERE session_id = ? ORDER BY joined_at, rowid',
  );
  const PLAYER = 'SELECT id, nickname, avatar, session_id AS code, status FROM players';
  const playerWithToken = db.prepare<[string], Player>(`${PLAYER} WHERE token = ?`);
  const playerWithId = db.prepare<[string], Player>(`${PLAYER} WHERE id = ?`);
  const insertPlayer = db.prepare(`
    INSERT INTO players (id, session_id, nickname, avatar, token, status, joined_at) VALUES (?, ?, ?, ?, ?, ?, ?)`);
  const dropToken = db.prepare('UPDATE players SET token = NULL WHERE id = ?');
  const removePlayer = db.prepare('DELETE FROM players WHERE id = ?');
  const startPlayers = db.prepare(`UPDATE players SET status = 'playing' WHERE session_id = ?`);
  // Best first. Equal XP goes to whoever joined first, so ranks don't jump about.
  const standings = db.prepare<[string], StandingRow>(`
    SELECT p.id, p.nickname, p.avatar, p.xp, p.status,
      count(a.closed_at) AS answered,
      count(CASE WHEN a.outcome = 'correct' THEN 1 END) AS correct,
      (SELECT q.realm FROM attempts l JOIN session_questions q ON q.id = l.session_question_id
        WHERE l.player_id = p.id ORDER BY l.position DESC LIMIT 1) AS realm
    FROM players p LEFT JOIN attempts a ON a.player_id = p.id
    WHERE p.session_id = ? GROUP BY p.id ORDER BY p.xp DESC, p.joined_at, p.rowid`);

  function getSession(code: string): Session {
    const row = sessionByCode.get(code.trim().toUpperCase());
    if (!row) throw new GameError('NOT_FOUND', 'No session has that room code.');
    return { ...row, settings: JSON.parse(row.settings) as Session['settings'] };
  }

  const questionCount = (s: Session) =>
    s.status === 'waiting' ? bank.forRealms(s.settings.enabledRealms).length : countQuestions.get(s.code) ?? 0;

  function raceEntries(s: Session, rows: StandingRow[]): (RaceEntry & StandingRow)[] {
    const total = questionCount(s);
    return rows.map((row) => ({
      ...row,
      realm: row.realm ?? s.settings.enabledRealms[0],
      overall: row.answered,
      total,
    }));
  }

  const ranked = (rows: StandingRow[]): LeaderboardEntry[] =>
    rows.map(({ id, nickname, avatar, xp }, i) => ({ id, nickname, avatar, rank: i + 1, xp }));

  function newCode(): string {
    const letter = () => CODE_LETTERS[Math.floor(deps.random() * CODE_LETTERS.length)];
    for (;;) {
      const code = Array.from({ length: 6 }, letter).join('');
      if (!sessionByCode.get(code)) return code;
    }
  }

  function copyQuestions(s: Session) {
    const questions = bank.forRealms(s.settings.enabledRealms);
    if (questions.length === 0) throw new GameError('NO_QUESTIONS', 'The chosen realms have no questions.');
    questions.forEach((q, i) => copyQuestion.run(s.code, i, q.realm, JSON.stringify(q)));
  }

  const deleteSession = db.transaction((code: string): { playerIds: string[] } => {
    const s = getSession(code);
    const playerIds = playersIn.all(s.code).map((p) => p.id);
    removeSession.run(s.code);
    return { playerIds };
  });

  return {
    ...play,

    createSession: db.transaction(({ name, settings }: NewSession): Session => {
      const code = newCode();
      insertSession.run(code, name, JSON.stringify(settings), deps.now());
      return getSession(code);
    }),

    session: getSession,

    publicRoom(code: string): PublicRoom {
      const s = getSession(code);
      return { code: s.code, name: s.name, status: s.status, realms: s.settings.enabledRealms };
    },

    join: db.transaction(
      (i: { code: string; nickname: string; avatar: string; replaceToken?: string }): JoinResult => {
        const s = getSession(i.code);
        if (s.status === 'completed') throw new GameError('SESSION_ENDED', 'This session has ended.');
        const nickname = i.nickname.trim();
        if (nickname.length < 1 || nickname.length > MAX_NICKNAME) {
          throw new GameError('INVALID_INPUT', `Use a nickname of 1 to ${MAX_NICKNAME} characters.`);
        }

        const replaced = i.replaceToken ? playerWithToken.get(i.replaceToken) : undefined;
        // A player who is still in a lobby has no results to keep.
        if (replaced) (replaced.status === 'waiting' ? removePlayer : dropToken).run(replaced.id);

        const others = playersIn.all(s.code);
        if (others.length >= MAX_PLAYERS) throw new GameError('NOT_ALLOWED', 'This room is full. Ask your host.');
        // SQLite only ignores case for A to Z, so names like Niña are compared here.
        if (others.some((p) => p.nickname.toLowerCase() === nickname.toLowerCase())) {
          throw new GameError('NICKNAME_TAKEN', 'Someone in this room already has that nickname.');
        }
        const playerId = randomUUID();
        const token = randomBytes(24).toString('base64url');
        const status: PlayerStatus = s.status === 'waiting' ? 'waiting' : 'playing';
        insertPlayer.run(playerId, s.code, nickname, i.avatar, token, status, deps.now());
        return { playerId, token, code: s.code, replacedPlayerId: replaced?.id ?? null };
      },
    ),

    playerByToken: (token: string): Player | null => playerWithToken.get(token) ?? null,

    leave(playerId: string) {
      const player = playerWithId.get(playerId);
      if (!player) throw new GameError('NOT_FOUND', 'That player is no longer here.');
      if (player.status !== 'waiting') throw new GameError('NOT_ALLOWED', "You can't leave once the game has started.");
      removePlayer.run(playerId);
    },

    kick(code: string, playerId: string) {
      const s = getSession(code);
      if (playerWithId.get(playerId)?.code !== s.code) {
        throw new GameError('NOT_FOUND', 'That player is no longer here.');
      }
      removePlayer.run(playerId);
    },

    changeStatus: db.transaction((code: string, action: SessionAction): Session => {
      const s = getSession(code);
      const status = nextStatus(s.status, action);
      if (!status) throw new GameError('NOT_ALLOWED', REFUSED[action]);
      const now = deps.now();
      if (action === 'start') {
        if (playersIn.all(s.code).length === 0) throw new GameError('NO_PLAYERS', 'Wait for a student to join first.');
        copyQuestions(s);
        startPlayers.run(s.code);
      }
      if (action === 'pause') changeClocks(s.code, (c) => pauseClock(c, now));
      if (action === 'resume') changeClocks(s.code, (c) => resumeClock(c, now));
      if (action === 'end') closeAll(s.code);
      saveStatus.run({
        code: s.code,
        status,
        startedAt: action === 'start' ? now : s.startedAt,
        endedAt: action === 'end' ? now : null,
      });
      return getSession(s.code);
    }),

    /** Pauses every running game, and gives open questions their full time again. */
    recoverAfterRestart: db.transaction((): number => {
      const now = deps.now();
      const running = allSessions.all().filter((s) => s.status === 'active' || s.status === 'paused');
      for (const s of running) {
        changeClocks(s.code, (c) => restartClock(c, now));
        saveStatus.run({ code: s.code, status: 'paused', startedAt: s.startedAt, endedAt: null });
      }
      return running.length;
    }),

    listSessions: (): SessionSummary[] =>
      allSessions.all().map((row) => ({ ...row, settings: JSON.parse(row.settings) as Session['settings'] })),

    deleteSession,

    deleteAllSessions: db.transaction((): { code: string; playerIds: string[] }[] =>
      allSessions.all().map(({ code }) => ({ code, ...deleteSession(code) })),
    ),

    lobbyPlayers: (code: string): LobbyPlayer[] => playersIn.all(code),

    leaderboard: (code: string): LeaderboardEntry[] => ranked(standings.all(code)),

    race: (code: string): RaceEntry[] =>
      raceEntries(getSession(code), standings.all(code)).map(
        ({ id, nickname, avatar, realm, overall, total, status }) => ({
          id,
          nickname,
          avatar,
          realm,
          overall,
          total,
          status,
        }),
      ),

    hostView(code: string): HostView {
      const session = getSession(code);
      const rows = standings.all(session.code);
      return {
        session,
        players: raceEntries(session, rows).map((entry) => ({ ...entry, connected: false })),
        leaderboard: ranked(rows).slice(0, 10),
        questionCount: questionCount(session),
      };
    },
  };
}

export type GameService = ReturnType<typeof createGameService>;
