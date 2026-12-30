CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS questions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  realm INTEGER NOT NULL,
  difficulty INTEGER NOT NULL,
  is_preset INTEGER NOT NULL,
  data TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('waiting', 'active', 'paused', 'completed')),
  settings TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  started_at INTEGER,
  ended_at INTEGER
);

-- The session's own copy of its questions, so editing the bank never changes a game or its results.
CREATE TABLE IF NOT EXISTS session_questions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id TEXT NOT NULL REFERENCES sessions (id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  realm INTEGER NOT NULL,
  data TEXT NOT NULL,
  UNIQUE (session_id, position)
);

CREATE TABLE IF NOT EXISTS players (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES sessions (id) ON DELETE CASCADE,
  nickname TEXT NOT NULL COLLATE NOCASE,
  avatar TEXT NOT NULL,
  -- Null once the student has started over as a new player.
  token TEXT UNIQUE,
  xp INTEGER NOT NULL DEFAULT 0 CHECK (xp >= 0),
  streak INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL CHECK (status IN ('waiting', 'playing', 'finished')),
  joined_at INTEGER NOT NULL,
  finished_at INTEGER,
  UNIQUE (session_id, nickname)
);

-- Created when a question opens. closed_at is null until it is answered, skipped or timed out.
CREATE TABLE IF NOT EXISTS attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  player_id TEXT NOT NULL REFERENCES players (id) ON DELETE CASCADE,
  session_question_id INTEGER NOT NULL REFERENCES session_questions (id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  opened_at INTEGER NOT NULL,
  paused_ms INTEGER NOT NULL DEFAULT 0,
  paused_at INTEGER,
  limit_ms INTEGER,
  freeze_ms INTEGER NOT NULL DEFAULT 0,
  option_order TEXT NOT NULL,
  hint_text TEXT,
  powerups TEXT NOT NULL DEFAULT '[]',
  removed_options TEXT NOT NULL DEFAULT '[]',
  closed_at INTEGER,
  answer TEXT,
  outcome TEXT CHECK (outcome IN ('correct', 'partial', 'wrong', 'skipped', 'timeout')),
  xp_earned INTEGER NOT NULL DEFAULT 0,
  time_taken_ms INTEGER,
  -- The full reply, so a repeated submit gets the same one.
  result TEXT,
  UNIQUE (player_id, session_question_id)
);

CREATE TABLE IF NOT EXISTS player_badges (
  player_id TEXT NOT NULL REFERENCES players (id) ON DELETE CASCADE,
  badge_id TEXT NOT NULL,
  earned_at INTEGER NOT NULL,
  PRIMARY KEY (player_id, badge_id)
);

CREATE INDEX IF NOT EXISTS attempts_by_question ON attempts (session_question_id);
