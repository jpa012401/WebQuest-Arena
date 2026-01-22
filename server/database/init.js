// SQLite schema setup
// Phase 1: Core Backend Setup - Database initialization

const Database = require('better-sqlite3');
const path = require('path');

const DB_PATH = path.join(__dirname, 'webquest.db');

function initializeDatabase() {
  const db = new Database(DB_PATH);

  // Enable foreign keys
  db.pragma('foreign_keys = ON');

  // Create sessions table
  db.exec(`
    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      status TEXT DEFAULT 'waiting' CHECK(status IN ('waiting', 'active', 'paused', 'completed')),
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      started_at DATETIME,
      ended_at DATETIME,
      settings TEXT DEFAULT '{}'
    )
  `);

  // Create players table
  db.exec(`
    CREATE TABLE IF NOT EXISTS players (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL,
      nickname TEXT NOT NULL,
      avatar TEXT,
      current_realm INTEGER DEFAULT 1,
      current_question INTEGER DEFAULT 0,
      total_xp INTEGER DEFAULT 0,
      status TEXT DEFAULT 'waiting' CHECK(status IN ('waiting', 'playing', 'finished')),
      joined_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      finished_at DATETIME,
      FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE
    )
  `);

  // Create questions table
  db.exec(`
    CREATE TABLE IF NOT EXISTS questions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      realm INTEGER NOT NULL CHECK(realm BETWEEN 1 AND 7),
      type TEXT NOT NULL CHECK(type IN ('mcq', 'truefalse', 'code', 'dragdrop', 'spoterror', 'outputpredict', 'matching', 'multiblanks', 'visualmatch')),
      difficulty INTEGER DEFAULT 1 CHECK(difficulty BETWEEN 1 AND 3),
      question TEXT NOT NULL,
      options TEXT,
      correct_answer TEXT NOT NULL,
      explanation TEXT,
      code_snippet TEXT,
      xp_value INTEGER DEFAULT 10,
      time_limit INTEGER DEFAULT 30,
      is_preset BOOLEAN DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      left_items TEXT,
      right_items TEXT,
      partial_credit BOOLEAN DEFAULT 0,
      hint TEXT,
      hint_penalty INTEGER DEFAULT 25,
      multi_select BOOLEAN DEFAULT 0
    )
  `);

  // Create answers table for analytics
  db.exec(`
    CREATE TABLE IF NOT EXISTS answers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id TEXT NOT NULL,
      player_id TEXT NOT NULL,
      question_id INTEGER NOT NULL,
      given_answer TEXT,
      is_correct BOOLEAN,
      time_taken INTEGER,
      xp_earned INTEGER DEFAULT 0,
      answered_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE,
      FOREIGN KEY (player_id) REFERENCES players(id) ON DELETE CASCADE,
      FOREIGN KEY (question_id) REFERENCES questions(id) ON DELETE CASCADE
    )
  `);

  // Create badges table
  db.exec(`
    CREATE TABLE IF NOT EXISTS badges (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT,
      icon TEXT,
      condition TEXT
    )
  `);

  // Create player_badges junction table
  db.exec(`
    CREATE TABLE IF NOT EXISTS player_badges (
      player_id TEXT NOT NULL,
      badge_id TEXT NOT NULL,
      earned_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (player_id, badge_id),
      FOREIGN KEY (player_id) REFERENCES players(id) ON DELETE CASCADE,
      FOREIGN KEY (badge_id) REFERENCES badges(id) ON DELETE CASCADE
    )
  `);

  // Create indexes for better query performance
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_players_session ON players(session_id);
    CREATE INDEX IF NOT EXISTS idx_answers_session ON answers(session_id);
    CREATE INDEX IF NOT EXISTS idx_answers_player ON answers(player_id);
    CREATE INDEX IF NOT EXISTS idx_answers_question ON answers(question_id);
    CREATE INDEX IF NOT EXISTS idx_questions_realm ON questions(realm);
    CREATE INDEX IF NOT EXISTS idx_player_badges_player ON player_badges(player_id);

    -- Performance optimization indexes (Phase 8)
    -- Index for analytics time-based queries
    CREATE INDEX IF NOT EXISTS idx_answers_session_time ON answers(session_id, answered_at);
    CREATE INDEX IF NOT EXISTS idx_answers_player_time ON answers(player_id, answered_at);

    -- Index for question loading by realm with preset filter
    CREATE INDEX IF NOT EXISTS idx_questions_realm_preset ON questions(realm, is_preset);

    -- Index for leaderboard queries (descending XP sort)
    CREATE INDEX IF NOT EXISTS idx_players_leaderboard ON players(session_id, total_xp DESC);

    -- Index for player status queries
    CREATE INDEX IF NOT EXISTS idx_players_status ON players(session_id, status);
  `);

  // Seed preset badges
  const insertBadge = db.prepare(`
    INSERT OR IGNORE INTO badges (id, name, description, icon, condition)
    VALUES (?, ?, ?, ?, ?)
  `);

  const presetBadges = [
    ['first_blood', 'First Blood', 'Answer first question correctly', 'first_blood.png', '{"type": "first_correct"}'],
    ['speed_demon', 'Speed Demon', 'Complete any realm under 2 minutes', 'speed_demon.png', '{"type": "realm_time", "max_seconds": 120}'],
    ['perfectionist', 'Perfectionist', 'Get 100% on any realm', 'perfectionist.png', '{"type": "realm_perfect"}'],
    ['html_hero', 'HTML Hero', 'Master Foundation Village', 'html_hero.png', '{"type": "realm_master", "realm": 1, "min_percent": 80}'],
    ['css_sorcerer', 'CSS Sorcerer', 'Master Style Sanctuary', 'css_sorcerer.png', '{"type": "realm_master", "realm": 2, "min_percent": 80}'],
    ['box_model_maven', 'Box Model Maven', 'Master Box Kingdom', 'box_maven.png', '{"type": "realm_master", "realm": 3, "min_percent": 80}'],
    ['tailwind_titan', 'Tailwind Titan', 'Master Wind Temple', 'tailwind_titan.png', '{"type": "realm_master", "realm": 4, "min_percent": 80}'],
    ['responsive_ranger', 'Responsive Ranger', 'Master Responsive Realm', 'responsive_ranger.png', '{"type": "realm_master", "realm": 5, "min_percent": 80}'],
    ['js_warrior', 'JS Warrior', 'Master Script Citadel', 'js_warrior.png', '{"type": "realm_master", "realm": 6, "min_percent": 80}'],
    ['ux_sage', 'UX Sage', 'Master Experience Peak', 'ux_sage.png', '{"type": "realm_master", "realm": 7, "min_percent": 80}'],
    ['full_stack_knight', 'Full Stack Knight', 'Complete all realms with 80%+', 'full_stack.png', '{"type": "all_realms", "min_percent": 80}'],
    ['speedrunner', 'Speedrunner', 'Finish entire quest under 15 minutes', 'speedrunner.png', '{"type": "total_time", "max_seconds": 900}'],
    ['streak_master', 'Streak Master', 'Get 10 correct answers in a row', 'streak_master.png', '{"type": "streak", "count": 10}'],
    // Gamification badges (Step 4d)
    ['combo_master', 'Combo Master', 'Reach maximum combo multiplier (2.5x)', '🔥', '{"type": "max_combo"}'],
    ['quick_draw', 'Quick Draw', 'Answer a question in under 3 seconds', '⚡', '{"type": "quick_answer", "max_seconds": 3}'],
    ['sharp_shooter', 'Sharp Shooter', 'Get 5 correct answers without using hints', '🎯', '{"type": "no_hints_streak", "count": 5}'],
    ['ice_cold', 'Ice Cold', 'Use Time Freeze power-up 3 times', '❄️', '{"type": "powerup_count", "powerup": "timeFreeze", "count": 3}'],
    ['fifty_fifty_fan', '50/50 Fan', 'Use 50/50 power-up 3 times', '½', '{"type": "powerup_count", "powerup": "fiftyFifty", "count": 3}'],
    ['skipper', 'Skipper', 'Skip 5 questions using power-up', '⏭️', '{"type": "powerup_count", "powerup": "skip", "count": 5}'],
    ['purist', 'Purist', 'Complete a realm without using hints or power-ups', '✨', '{"type": "no_assistance_realm"}'],
    ['hint_hunter', 'Hint Hunter', 'Use hints on 10 different questions', '💡', '{"type": "hint_count", "count": 10}']
  ];

  const insertBadges = db.transaction(() => {
    for (const badge of presetBadges) {
      insertBadge.run(...badge);
    }
  });

  insertBadges();

  console.log('Database initialized successfully at:', DB_PATH);
  console.log('Tables created: sessions, players, questions, answers, badges, player_badges');
  console.log('Preset badges seeded:', presetBadges.length);

  db.close();
  return DB_PATH;
}

// Run if called directly
if (require.main === module) {
  initializeDatabase();
}

module.exports = { initializeDatabase, DB_PATH };
