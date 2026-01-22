// Analytics/export endpoints
// Phase 3: Basic Analytics Display

const express = require('express');
const router = express.Router();
const { sessions, players, analytics, answers } = require('../database/queries');

// GET /api/analytics - List available endpoints
router.get('/', (req, res) => {
  res.json({
    success: true,
    message: 'Analytics API',
    availableEndpoints: [
      'GET /api/analytics/session/:id - Session analytics summary',
      'GET /api/analytics/session/:id/questions - Per-question statistics',
      'GET /api/analytics/session/:id/realms - Realm performance breakdown',
      'GET /api/analytics/session/:id/players - Player performance list',
      'GET /api/analytics/session/:id/common-errors - Most missed questions',
      'GET /api/analytics/session/:id/export - Export session data (JSON/CSV)',
      'GET /api/analytics/player/:id - Individual player analytics'
    ]
  });
});

// GET /api/analytics/session/:id - Session analytics summary
router.get('/session/:id', (req, res) => {
  try {
    const { id } = req.params;

    const session = sessions.getById(id);
    if (!session) {
      return res.status(404).json({ success: false, error: 'Session not found' });
    }

    const stats = analytics.getSessionStats(id);
    const realmPerformance = analytics.getRealmPerformance(id);
    const sessionPlayers = players.getBySessionId(id);

    // Calculate accuracy
    const accuracy = stats.total_answers > 0
      ? Math.round((stats.correct_answers / stats.total_answers) * 100)
      : 0;

    // Calculate completion rate
    const completionRate = stats.total_players > 0
      ? Math.round((stats.finished_players / stats.total_players) * 100)
      : 0;

    res.json({
      success: true,
      session: {
        id: session.id,
        name: session.name,
        status: session.status,
        created_at: session.created_at,
        started_at: session.started_at,
        ended_at: session.ended_at,
        settings: session.settings
      },
      summary: {
        totalPlayers: stats.total_players || 0,
        finishedPlayers: stats.finished_players || 0,
        completionRate,
        totalAnswers: stats.total_answers || 0,
        correctAnswers: stats.correct_answers || 0,
        accuracy,
        avgXp: Math.round(stats.avg_xp || 0),
        maxXp: stats.max_xp || 0,
        minXp: stats.min_xp || 0,
        avgTimePerQuestion: Math.round(stats.avg_time || 0)
      },
      realmPerformance,
      topPlayers: sessionPlayers.slice(0, 5).map((p, i) => ({
        rank: i + 1,
        nickname: p.nickname,
        avatar: p.avatar,
        totalXp: p.total_xp,
        status: p.status,
        currentRealm: p.current_realm
      }))
    });
  } catch (error) {
    console.error('Error fetching session analytics:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch analytics' });
  }
});

// GET /api/analytics/session/:id/questions - Per-question statistics
router.get('/session/:id/questions', (req, res) => {
  try {
    const { id } = req.params;

    const session = sessions.getById(id);
    if (!session) {
      return res.status(404).json({ success: false, error: 'Session not found' });
    }

    const questionStats = analytics.getQuestionStats(id);

    res.json({
      success: true,
      sessionId: id,
      questions: questionStats
    });
  } catch (error) {
    console.error('Error fetching question stats:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch question statistics' });
  }
});

// GET /api/analytics/session/:id/realms - Realm performance breakdown
router.get('/session/:id/realms', (req, res) => {
  try {
    const { id } = req.params;

    const session = sessions.getById(id);
    if (!session) {
      return res.status(404).json({ success: false, error: 'Session not found' });
    }

    const realmPerformance = analytics.getRealmPerformance(id);

    // Add realm names
    const REALM_NAMES = {
      1: 'Foundation Village',
      2: 'Style Sanctuary',
      3: 'Box Kingdom',
      4: 'Wind Temple',
      5: 'Responsive Realm',
      6: 'Script Citadel',
      7: 'Experience Peak'
    };

    const realmsWithNames = realmPerformance.map(r => ({
      ...r,
      name: REALM_NAMES[r.realm] || `Realm ${r.realm}`
    }));

    res.json({
      success: true,
      sessionId: id,
      realms: realmsWithNames
    });
  } catch (error) {
    console.error('Error fetching realm performance:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch realm performance' });
  }
});

// GET /api/analytics/session/:id/players - Player performance list
router.get('/session/:id/players', (req, res) => {
  try {
    const { id } = req.params;

    const session = sessions.getById(id);
    if (!session) {
      return res.status(404).json({ success: false, error: 'Session not found' });
    }

    const sessionPlayers = players.getBySessionId(id);

    // Use batch query to get all player stats in 3 queries instead of N*3 queries
    const batchStats = analytics.getBatchPlayerStats(id);

    // Get detailed stats for each player
    const playerDetails = sessionPlayers.map(p => {
      const stats = batchStats.get(p.id);
      return {
        id: p.id,
        nickname: p.nickname,
        avatar: p.avatar,
        status: p.status,
        totalXp: p.total_xp,
        currentRealm: p.current_realm,
        currentQuestion: p.current_question,
        joinedAt: p.joined_at,
        finishedAt: p.finished_at,
        accuracy: stats && stats.total_answers > 0
          ? Math.round((stats.correct_answers / stats.total_answers) * 100)
          : 0,
        totalAnswers: stats?.total_answers || 0,
        correctAnswers: stats?.correct_answers || 0,
        avgTime: Math.round(stats?.avg_time || 0),
        badges: stats?.badges || []
      };
    });

    res.json({
      success: true,
      sessionId: id,
      players: playerDetails
    });
  } catch (error) {
    console.error('Error fetching player performance:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch player performance' });
  }
});

// GET /api/analytics/session/:id/common-errors - Most missed questions
router.get('/session/:id/common-errors', (req, res) => {
  try {
    const { id } = req.params;
    const { limit = 10 } = req.query;

    const session = sessions.getById(id);
    if (!session) {
      return res.status(404).json({ success: false, error: 'Session not found' });
    }

    const commonErrors = analytics.getCommonErrors(id, parseInt(limit));

    // Add realm names
    const REALM_NAMES = {
      1: 'Foundation Village',
      2: 'Style Sanctuary',
      3: 'Box Kingdom',
      4: 'Wind Temple',
      5: 'Responsive Realm',
      6: 'Script Citadel',
      7: 'Experience Peak'
    };

    const errorsWithNames = commonErrors.map(e => ({
      ...e,
      realm_name: REALM_NAMES[e.realm] || `Realm ${e.realm}`
    }));

    res.json({
      success: true,
      sessionId: id,
      commonErrors: errorsWithNames
    });
  } catch (error) {
    console.error('Error fetching common errors:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch common errors' });
  }
});

// GET /api/analytics/session/:id/export - Export session data
router.get('/session/:id/export', (req, res) => {
  try {
    const { id } = req.params;
    const { format = 'json' } = req.query;

    const session = sessions.getById(id);
    if (!session) {
      return res.status(404).json({ success: false, error: 'Session not found' });
    }

    const exportData = analytics.exportSessionData(id);

    if (format === 'csv') {
      // Performance optimization: Group answers by player_id using Map (O(n) instead of O(n²))
      const answersByPlayer = new Map();
      for (const answer of exportData.answers) {
        if (!answersByPlayer.has(answer.player_id)) {
          answersByPlayer.set(answer.player_id, []);
        }
        answersByPlayer.get(answer.player_id).push(answer);
      }

      // Generate CSV for players
      const headers = ['Rank', 'Nickname', 'Status', 'Total XP', 'Correct Answers', 'Total Answers', 'Accuracy %', 'Current Realm'];
      const rows = exportData.players.map((p, i) => {
        const playerAnswers = answersByPlayer.get(p.id) || [];
        const correctCount = playerAnswers.filter(a => a.is_correct).length;
        const accuracy = playerAnswers.length > 0 ? Math.round((correctCount / playerAnswers.length) * 100) : 0;
        return [
          i + 1,
          `"${p.nickname}"`,
          p.status,
          p.total_xp,
          correctCount,
          playerAnswers.length,
          accuracy,
          p.current_realm
        ].join(',');
      });

      const csv = [headers.join(','), ...rows].join('\n');

      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="session-${id}-results.csv"`);
      return res.send(csv);
    }

    // JSON format
    res.json({
      success: true,
      ...exportData
    });
  } catch (error) {
    console.error('Error exporting session data:', error);
    res.status(500).json({ success: false, error: 'Failed to export session data' });
  }
});

// GET /api/analytics/player/:id - Individual player analytics
router.get('/player/:id', (req, res) => {
  try {
    const { id } = req.params;

    const stats = analytics.getPlayerStats(id);
    if (!stats) {
      return res.status(404).json({ success: false, error: 'Player not found' });
    }

    // Add realm names to realm stats
    const REALM_NAMES = {
      1: 'Foundation Village',
      2: 'Style Sanctuary',
      3: 'Box Kingdom',
      4: 'Wind Temple',
      5: 'Responsive Realm',
      6: 'Script Citadel',
      7: 'Experience Peak'
    };

    const realmStatsWithNames = (stats.realmStats || []).map(r => ({
      ...r,
      name: REALM_NAMES[r.realm] || `Realm ${r.realm}`,
      accuracy: r.total > 0 ? Math.round((r.correct / r.total) * 100) : 0
    }));

    // Get player's answers with question details
    const playerAnswers = answers.getPlayerReview(id) || [];

    res.json({
      success: true,
      player: {
        id: stats.player.id,
        nickname: stats.player.nickname,
        avatar: stats.player.avatar,
        status: stats.player.status,
        total_xp: stats.player.total_xp,
        current_realm: stats.player.current_realm,
        current_question: stats.player.current_question,
        joined_at: stats.player.joined_at,
        finished_at: stats.player.finished_at
      },
      stats: {
        total_answers: stats.total_answers || 0,
        correct_answers: stats.correct_answers || 0,
        avg_time: Math.round(stats.avg_time || 0),
        total_xp_earned: stats.total_xp_earned || 0
      },
      realmStats: realmStatsWithNames,
      badges: stats.badges,
      answers: playerAnswers.map(a => ({
        question_id: a.question_id,
        question: a.question,
        realm: a.realm,
        type: a.type,
        difficulty: a.difficulty,
        is_correct: a.is_correct,
        given_answer: a.given_answer,
        correct_answer: a.correct_answer,
        options: a.options,
        explanation: a.explanation,
        code_snippet: a.code_snippet,
        time_taken: a.time_taken,
        xp_earned: a.xp_earned
      }))
    });
  } catch (error) {
    console.error('Error fetching player analytics:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch player analytics' });
  }
});

module.exports = router;
