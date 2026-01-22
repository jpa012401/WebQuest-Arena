// Database operations
// Phase 1: Core Backend Setup - Database query helpers

const Database = require('better-sqlite3');
const path = require('path');

const DB_PATH = path.join(__dirname, 'webquest.db');

// Get database connection (singleton pattern)
let dbInstance = null;

function getDb() {
  if (!dbInstance) {
    try {
      dbInstance = new Database(DB_PATH);
      dbInstance.pragma('foreign_keys = ON');
    } catch (err) {
      console.error('Failed to open database:', err.message);
      throw new Error('Database connection failed');
    }
  }
  return dbInstance;
}

// Safe JSON parse helper to prevent crashes from corrupted data
function safeJsonParse(str, fallback = null) {
  if (!str) return fallback;
  try {
    return JSON.parse(str);
  } catch (e) {
    return fallback;
  }
}

// ============================================
// SESSION QUERIES
// ============================================

const sessions = {
  create: (id, name, settings = {}) => {
    const db = getDb();
    const stmt = db.prepare(`
      INSERT INTO sessions (id, name, settings)
      VALUES (?, ?, ?)
    `);
    stmt.run(id, name, JSON.stringify(settings));
    return sessions.getById(id);
  },

  getById: (id) => {
    const db = getDb();
    const stmt = db.prepare('SELECT * FROM sessions WHERE id = ?');
    const session = stmt.get(id);
    if (session && session.settings) {
      try {
        session.settings = JSON.parse(session.settings);
      } catch (e) {
        session.settings = {};
      }
    }
    return session;
  },

  getAll: () => {
    const db = getDb();
    const stmt = db.prepare('SELECT * FROM sessions ORDER BY created_at DESC');
    return stmt.all().map(session => ({
      ...session,
      settings: safeJsonParse(session.settings, {})
    }));
  },

  updateStatus: (id, status) => {
    const db = getDb();
    const updates = { status };

    if (status === 'active') {
      updates.started_at = new Date().toISOString();
    } else if (status === 'completed') {
      updates.ended_at = new Date().toISOString();
    }

    const setClauses = Object.keys(updates).map(k => `${k} = ?`).join(', ');
    const stmt = db.prepare(`UPDATE sessions SET ${setClauses} WHERE id = ?`);
    stmt.run(...Object.values(updates), id);
    return sessions.getById(id);
  },

  updateSettings: (id, settings) => {
    const db = getDb();
    const stmt = db.prepare('UPDATE sessions SET settings = ? WHERE id = ?');
    stmt.run(JSON.stringify(settings), id);
    return sessions.getById(id);
  },

  delete: (id) => {
    const db = getDb();
    const stmt = db.prepare('DELETE FROM sessions WHERE id = ?');
    return stmt.run(id);
  }
};

// ============================================
// PLAYER QUERIES
// ============================================

const players = {
  create: (id, sessionId, nickname, avatar = null) => {
    const db = getDb();
    const stmt = db.prepare(`
      INSERT INTO players (id, session_id, nickname, avatar)
      VALUES (?, ?, ?, ?)
    `);
    stmt.run(id, sessionId, nickname, avatar);
    return players.getById(id);
  },

  getById: (id) => {
    const db = getDb();
    const stmt = db.prepare('SELECT * FROM players WHERE id = ?');
    return stmt.get(id);
  },

  getBySessionId: (sessionId) => {
    const db = getDb();
    const stmt = db.prepare(`
      SELECT * FROM players
      WHERE session_id = ?
      ORDER BY total_xp DESC, joined_at ASC
    `);
    return stmt.all(sessionId);
  },

  updateProgress: (id, { currentRealm, currentQuestion, totalXp, status }) => {
    const db = getDb();
    const updates = {};
    if (currentRealm !== undefined) updates.current_realm = currentRealm;
    if (currentQuestion !== undefined) updates.current_question = currentQuestion;
    if (totalXp !== undefined) updates.total_xp = totalXp;
    if (status !== undefined) updates.status = status;

    if (status === 'finished') {
      updates.finished_at = new Date().toISOString();
    }

    if (Object.keys(updates).length === 0) return players.getById(id);

    const setClauses = Object.keys(updates).map(k => `${k} = ?`).join(', ');
    const stmt = db.prepare(`UPDATE players SET ${setClauses} WHERE id = ?`);
    stmt.run(...Object.values(updates), id);
    return players.getById(id);
  },

  addXp: (id, xpAmount) => {
    const db = getDb();
    const stmt = db.prepare('UPDATE players SET total_xp = total_xp + ? WHERE id = ?');
    stmt.run(xpAmount, id);
    return players.getById(id);
  },

  delete: (id) => {
    const db = getDb();
    const stmt = db.prepare('DELETE FROM players WHERE id = ?');
    return stmt.run(id);
  },

  getLeaderboard: (sessionId, limit = 10) => {
    const db = getDb();
    // SQLite doesn't support NULLS LAST, so we use CASE WHEN to sort NULLs last
    const stmt = db.prepare(`
      SELECT id, nickname, avatar, current_realm, current_question, total_xp, status
      FROM players
      WHERE session_id = ?
      ORDER BY total_xp DESC, CASE WHEN finished_at IS NULL THEN 1 ELSE 0 END, finished_at ASC
      LIMIT ?
    `);
    return stmt.all(sessionId, limit);
  }
};

// ============================================
// QUESTION QUERIES
// ============================================

const questions = {
  getAll: () => {
    const db = getDb();
    const stmt = db.prepare('SELECT * FROM questions ORDER BY realm, id');
    return stmt.all().map(q => ({
      ...q,
      options: safeJsonParse(q.options, null),
      left_items: safeJsonParse(q.left_items, null),
      right_items: safeJsonParse(q.right_items, null)
    }));
  },

  getById: (id) => {
    const db = getDb();
    const stmt = db.prepare('SELECT * FROM questions WHERE id = ?');
    const q = stmt.get(id);
    if (q) {
      q.options = safeJsonParse(q.options, null);
      q.left_items = safeJsonParse(q.left_items, null);
      q.right_items = safeJsonParse(q.right_items, null);
    }
    return q;
  },

  getByRealm: (realm) => {
    const db = getDb();
    const stmt = db.prepare('SELECT * FROM questions WHERE realm = ? ORDER BY difficulty, id');
    return stmt.all(realm).map(q => ({
      ...q,
      options: safeJsonParse(q.options, null),
      left_items: safeJsonParse(q.left_items, null),
      right_items: safeJsonParse(q.right_items, null)
    }));
  },

  create: (questionData) => {
    const db = getDb();
    const {
      realm, type, difficulty = 1, question, options,
      correct_answer, explanation, code_snippet,
      xp_value = 10, time_limit = 30, is_preset = false,
      left_items, right_items
    } = questionData;

    const stmt = db.prepare(`
      INSERT INTO questions
      (realm, type, difficulty, question, options, correct_answer, explanation, code_snippet, xp_value, time_limit, is_preset, left_items, right_items)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const result = stmt.run(
      realm, type, difficulty, question,
      options ? JSON.stringify(options) : null,
      correct_answer, explanation, code_snippet,
      xp_value, time_limit, is_preset ? 1 : 0,
      left_items ? JSON.stringify(left_items) : null,
      right_items ? JSON.stringify(right_items) : null
    );

    return questions.getById(result.lastInsertRowid);
  },

  update: (id, questionData) => {
    const db = getDb();
    const allowedFields = [
      'realm', 'type', 'difficulty', 'question', 'options',
      'correct_answer', 'explanation', 'code_snippet', 'xp_value', 'time_limit',
      'left_items', 'right_items'
    ];

    const jsonFields = ['options', 'left_items', 'right_items'];

    const updates = {};
    for (const field of allowedFields) {
      if (questionData[field] !== undefined) {
        updates[field] = jsonFields.includes(field)
          ? JSON.stringify(questionData[field])
          : questionData[field];
      }
    }

    if (Object.keys(updates).length === 0) return questions.getById(id);

    const setClauses = Object.keys(updates).map(k => `${k} = ?`).join(', ');
    const stmt = db.prepare(`UPDATE questions SET ${setClauses} WHERE id = ?`);
    stmt.run(...Object.values(updates), id);
    return questions.getById(id);
  },

  delete: (id) => {
    const db = getDb();
    const stmt = db.prepare('DELETE FROM questions WHERE id = ?');
    return stmt.run(id);
  },

  getCountByRealm: () => {
    const db = getDb();
    const stmt = db.prepare(`
      SELECT realm, COUNT(*) as count
      FROM questions
      GROUP BY realm
      ORDER BY realm
    `);
    return stmt.all();
  },

  getForSession: (enabledRealms = [1, 2, 3, 4, 5, 6, 7]) => {
    const db = getDb();
    const placeholders = enabledRealms.map(() => '?').join(',');
    const stmt = db.prepare(`
      SELECT * FROM questions
      WHERE realm IN (${placeholders})
      ORDER BY realm, difficulty, id
    `);
    return stmt.all(...enabledRealms).map(q => ({
      ...q,
      options: safeJsonParse(q.options, null),
      left_items: safeJsonParse(q.left_items, null),
      right_items: safeJsonParse(q.right_items, null)
    }));
  }
};

// ============================================
// ANSWER QUERIES
// ============================================

const answers = {
  create: (sessionId, playerId, questionId, givenAnswer, isCorrect, timeTaken, xpEarned = 0) => {
    const db = getDb();
    const stmt = db.prepare(`
      INSERT INTO answers (session_id, player_id, question_id, given_answer, is_correct, time_taken, xp_earned)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    const result = stmt.run(sessionId, playerId, questionId, givenAnswer, isCorrect ? 1 : 0, timeTaken, xpEarned);
    return answers.getById(result.lastInsertRowid);
  },

  getById: (id) => {
    const db = getDb();
    const stmt = db.prepare('SELECT * FROM answers WHERE id = ?');
    return stmt.get(id);
  },

  getByPlayer: (playerId) => {
    const db = getDb();
    const stmt = db.prepare(`
      SELECT a.*, q.question, q.correct_answer, q.explanation, q.realm, q.type
      FROM answers a
      JOIN questions q ON a.question_id = q.id
      WHERE a.player_id = ?
      ORDER BY a.answered_at
    `);
    return stmt.all(playerId);
  },

  getBySession: (sessionId) => {
    const db = getDb();
    const stmt = db.prepare(`
      SELECT a.*, p.nickname, q.question, q.realm
      FROM answers a
      JOIN players p ON a.player_id = p.id
      JOIN questions q ON a.question_id = q.id
      WHERE a.session_id = ?
      ORDER BY a.answered_at
    `);
    return stmt.all(sessionId);
  },

  getPlayerReview: (playerId) => {
    const db = getDb();
    const stmt = db.prepare(`
      SELECT
        a.id as answer_id,
        a.given_answer,
        a.is_correct,
        a.time_taken,
        a.xp_earned,
        q.id as question_id,
        q.realm,
        q.type,
        q.difficulty,
        q.question,
        q.options,
        q.correct_answer,
        q.explanation,
        q.code_snippet,
        q.xp_value
      FROM answers a
      JOIN questions q ON a.question_id = q.id
      WHERE a.player_id = ?
      ORDER BY q.realm, a.answered_at
    `);
    return stmt.all(playerId).map(row => ({
      ...row,
      options: safeJsonParse(row.options, null)
    }));
  }
};

// ============================================
// BADGE QUERIES
// ============================================

const badges = {
  getAll: () => {
    const db = getDb();
    const stmt = db.prepare('SELECT * FROM badges');
    return stmt.all().map(b => ({
      ...b,
      condition: safeJsonParse(b.condition, null)
    }));
  },

  getById: (id) => {
    const db = getDb();
    const stmt = db.prepare('SELECT * FROM badges WHERE id = ?');
    const badge = stmt.get(id);
    if (badge && badge.condition) {
      try {
        badge.condition = JSON.parse(badge.condition);
      } catch (e) {
        badge.condition = null;
      }
    }
    return badge;
  },

  awardToPlayer: (playerId, badgeId) => {
    const db = getDb();
    const stmt = db.prepare(`
      INSERT OR IGNORE INTO player_badges (player_id, badge_id)
      VALUES (?, ?)
    `);
    return stmt.run(playerId, badgeId);
  },

  getPlayerBadges: (playerId) => {
    const db = getDb();
    const stmt = db.prepare(`
      SELECT b.*, pb.earned_at
      FROM player_badges pb
      JOIN badges b ON pb.badge_id = b.id
      WHERE pb.player_id = ?
      ORDER BY pb.earned_at
    `);
    return stmt.all(playerId).map(b => ({
      ...b,
      condition: safeJsonParse(b.condition, null)
    }));
  }
};

// ============================================
// ANALYTICS QUERIES
// ============================================

const analytics = {
  getSessionStats: (sessionId) => {
    const db = getDb();

    // Get player count and scores
    const playerStats = db.prepare(`
      SELECT
        COUNT(*) as total_players,
        SUM(CASE WHEN status = 'finished' THEN 1 ELSE 0 END) as finished_players,
        AVG(total_xp) as avg_xp,
        MAX(total_xp) as max_xp,
        MIN(total_xp) as min_xp
      FROM players WHERE session_id = ?
    `).get(sessionId);

    // Get answer stats
    const answerStats = db.prepare(`
      SELECT
        COUNT(*) as total_answers,
        SUM(CASE WHEN is_correct THEN 1 ELSE 0 END) as correct_answers,
        AVG(time_taken) as avg_time
      FROM answers WHERE session_id = ?
    `).get(sessionId);

    return { ...playerStats, ...answerStats };
  },

  getQuestionStats: (sessionId) => {
    const db = getDb();
    const stmt = db.prepare(`
      SELECT
        q.id,
        q.realm,
        q.question,
        q.type,
        COUNT(a.id) as attempts,
        SUM(CASE WHEN a.is_correct THEN 1 ELSE 0 END) as correct_count,
        ROUND(100.0 * SUM(CASE WHEN a.is_correct THEN 1 ELSE 0 END) / COUNT(a.id), 1) as success_rate,
        ROUND(AVG(a.time_taken), 1) as avg_time
      FROM answers a
      JOIN questions q ON a.question_id = q.id
      WHERE a.session_id = ?
      GROUP BY q.id
      ORDER BY success_rate ASC
    `);
    return stmt.all(sessionId);
  },

  getCommonErrors: (sessionId, limit = 10) => {
    const db = getDb();
    const stmt = db.prepare(`
      SELECT
        q.id as question_id,
        q.realm,
        q.question,
        q.correct_answer,
        a.given_answer,
        COUNT(*) as error_count
      FROM answers a
      JOIN questions q ON a.question_id = q.id
      WHERE a.session_id = ? AND a.is_correct = 0
      GROUP BY q.id, a.given_answer
      ORDER BY error_count DESC
      LIMIT ?
    `);
    return stmt.all(sessionId, limit);
  },

  getRealmPerformance: (sessionId) => {
    const db = getDb();
    const stmt = db.prepare(`
      SELECT
        q.realm,
        COUNT(a.id) as total_answers,
        SUM(CASE WHEN a.is_correct THEN 1 ELSE 0 END) as correct_answers,
        ROUND(100.0 * SUM(CASE WHEN a.is_correct THEN 1 ELSE 0 END) / COUNT(a.id), 1) as success_rate,
        ROUND(AVG(a.time_taken), 1) as avg_time
      FROM answers a
      JOIN questions q ON a.question_id = q.id
      WHERE a.session_id = ?
      GROUP BY q.realm
      ORDER BY q.realm
    `);
    return stmt.all(sessionId);
  },

  getPlayerStats: (playerId) => {
    const db = getDb();

    const player = players.getById(playerId);
    if (!player) return null;

    const answerStats = db.prepare(`
      SELECT
        COUNT(*) as total_answers,
        SUM(CASE WHEN is_correct THEN 1 ELSE 0 END) as correct_answers,
        SUM(xp_earned) as total_xp_earned,
        AVG(time_taken) as avg_time
      FROM answers WHERE player_id = ?
    `).get(playerId);

    const realmStats = db.prepare(`
      SELECT
        q.realm,
        COUNT(a.id) as total,
        SUM(CASE WHEN a.is_correct THEN 1 ELSE 0 END) as correct
      FROM answers a
      JOIN questions q ON a.question_id = q.id
      WHERE a.player_id = ?
      GROUP BY q.realm
      ORDER BY q.realm
    `).all(playerId);

    const playerBadges = badges.getPlayerBadges(playerId);

    return {
      player,
      ...answerStats,
      realmStats,
      badges: playerBadges
    };
  },

  /**
   * Batch fetch player stats for all players in a session
   * Performance optimization to avoid N+1 queries
   * @param {string} sessionId - Session ID
   * @returns {Map} Map of playerId -> stats object
   */
  getBatchPlayerStats: (sessionId) => {
    const db = getDb();

    // Single query for all answer stats grouped by player
    const allAnswerStats = db.prepare(`
      SELECT
        a.player_id,
        COUNT(*) as total_answers,
        SUM(CASE WHEN a.is_correct THEN 1 ELSE 0 END) as correct_answers,
        SUM(a.xp_earned) as total_xp_earned,
        AVG(a.time_taken) as avg_time
      FROM answers a
      WHERE a.session_id = ?
      GROUP BY a.player_id
    `).all(sessionId);

    // Single query for all realm stats grouped by player
    const allRealmStats = db.prepare(`
      SELECT
        a.player_id,
        q.realm,
        COUNT(a.id) as total,
        SUM(CASE WHEN a.is_correct THEN 1 ELSE 0 END) as correct
      FROM answers a
      JOIN questions q ON a.question_id = q.id
      WHERE a.session_id = ?
      GROUP BY a.player_id, q.realm
      ORDER BY a.player_id, q.realm
    `).all(sessionId);

    // Single query for all badges grouped by player
    const allBadges = db.prepare(`
      SELECT
        pb.player_id,
        b.id,
        b.name,
        b.description,
        b.icon,
        b.condition,
        pb.earned_at
      FROM player_badges pb
      JOIN badges b ON pb.badge_id = b.id
      JOIN players p ON pb.player_id = p.id
      WHERE p.session_id = ?
      ORDER BY pb.player_id, pb.earned_at
    `).all(sessionId);

    // Build result map
    const statsMap = new Map();

    // Process answer stats
    for (const stat of allAnswerStats) {
      statsMap.set(stat.player_id, {
        total_answers: stat.total_answers,
        correct_answers: stat.correct_answers,
        total_xp_earned: stat.total_xp_earned,
        avg_time: stat.avg_time,
        realmStats: [],
        badges: []
      });
    }

    // Process realm stats
    for (const rs of allRealmStats) {
      const playerStats = statsMap.get(rs.player_id);
      if (playerStats) {
        playerStats.realmStats.push({
          realm: rs.realm,
          total: rs.total,
          correct: rs.correct
        });
      }
    }

    // Process badges
    for (const badge of allBadges) {
      const playerStats = statsMap.get(badge.player_id);
      if (playerStats) {
        playerStats.badges.push({
          id: badge.id,
          name: badge.name,
          description: badge.description,
          icon: badge.icon,
          condition: safeJsonParse(badge.condition, null),
          earned_at: badge.earned_at
        });
      }
    }

    return statsMap;
  },

  exportSessionData: (sessionId) => {
    const db = getDb();

    const session = sessions.getById(sessionId);
    const sessionPlayers = players.getBySessionId(sessionId);
    const sessionAnswers = answers.getBySession(sessionId);
    const stats = analytics.getSessionStats(sessionId);
    const questionStats = analytics.getQuestionStats(sessionId);
    const realmPerformance = analytics.getRealmPerformance(sessionId);
    const commonErrors = analytics.getCommonErrors(sessionId);

    return {
      session,
      players: sessionPlayers,
      answers: sessionAnswers,
      stats,
      questionStats,
      realmPerformance,
      commonErrors,
      exportedAt: new Date().toISOString()
    };
  }
};

// Close database connection (for cleanup)
function closeDb() {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
}

module.exports = {
  getDb,
  closeDb,
  sessions,
  players,
  questions,
  answers,
  badges,
  analytics
};
