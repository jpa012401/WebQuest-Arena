// Host control endpoints
// Phase 1: Core Backend Setup - Host API routes

const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { sessions, players, questions } = require('../database/queries');

const router = express.Router();

// Generate a 6-character room code
function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
}

// POST /api/host/session - Create new session
router.post('/session', (req, res) => {
  try {
    const { name, settings = {} } = req.body;

    if (!name || typeof name !== 'string' || name.trim().length === 0) {
      return res.status(400).json({ error: 'Session name is required' });
    }

    const sessionId = generateRoomCode();

    // Default settings
    const defaultSettings = {
      enabledRealms: [1, 2, 3, 4, 5, 6, 7],
      timeLimit: null,
      questionTimeLimit: 30,
      showLeaderboard: true,
      allowLateJoin: true
    };

    const mergedSettings = { ...defaultSettings, ...settings };
    const session = sessions.create(sessionId, name.trim(), mergedSettings);

    res.status(201).json({
      success: true,
      session: {
        ...session,
        roomCode: sessionId
      }
    });
  } catch (error) {
    console.error('Error creating session:', error);
    res.status(500).json({ error: 'Failed to create session' });
  }
});

// GET /api/host/session/:id - Get session details
router.get('/session/:id', (req, res) => {
  try {
    const { id } = req.params;
    const session = sessions.getById(id);

    if (!session) {
      return res.status(404).json({ error: 'Session not found' });
    }

    const sessionPlayers = players.getBySessionId(id);
    const questionCounts = questions.getCountByRealm();

    res.json({
      success: true,
      session,
      players: sessionPlayers,
      questionCounts
    });
  } catch (error) {
    console.error('Error getting session:', error);
    res.status(500).json({ error: 'Failed to get session' });
  }
});

// GET /api/host/sessions - Get all sessions
router.get('/sessions', (req, res) => {
  try {
    const allSessions = sessions.getAll();
    res.json({
      success: true,
      sessions: allSessions
    });
  } catch (error) {
    console.error('Error getting sessions:', error);
    res.status(500).json({ error: 'Failed to get sessions' });
  }
});

// DELETE /api/host/sessions - Delete all sessions
router.delete('/sessions', (req, res) => {
  try {
    const allSessions = sessions.getAll();
    let deletedCount = 0;
    for (const session of allSessions) {
      sessions.delete(session.id);
      deletedCount++;
    }
    res.json({
      success: true,
      message: `Deleted ${deletedCount} session(s)`
    });
  } catch (error) {
    console.error('Error deleting all sessions:', error);
    res.status(500).json({ error: 'Failed to delete sessions' });
  }
});

// PUT /api/host/session/:id - Update session (start/pause/resume/end)
router.put('/session/:id', (req, res) => {
  try {
    const { id } = req.params;
    const { action, settings } = req.body;

    const session = sessions.getById(id);
    if (!session) {
      return res.status(404).json({ error: 'Session not found' });
    }

    let updatedSession;

    if (action) {
      const validActions = {
        start: 'active',
        pause: 'paused',
        resume: 'active',
        end: 'completed'
      };

      if (!validActions[action]) {
        return res.status(400).json({ error: 'Invalid action. Use: start, pause, resume, or end' });
      }

      // Validate state transitions
      const currentStatus = session.status;
      if (action === 'start' && currentStatus !== 'waiting') {
        return res.status(400).json({ error: 'Can only start a waiting session' });
      }
      if (action === 'pause' && currentStatus !== 'active') {
        return res.status(400).json({ error: 'Can only pause an active session' });
      }
      if (action === 'resume' && currentStatus !== 'paused') {
        return res.status(400).json({ error: 'Can only resume a paused session' });
      }
      if (action === 'end' && !['active', 'paused'].includes(currentStatus)) {
        return res.status(400).json({ error: 'Can only end an active or paused session' });
      }

      updatedSession = sessions.updateStatus(id, validActions[action]);

      // If starting the game, update all waiting players to playing
      if (action === 'start') {
        const sessionPlayers = players.getBySessionId(id);
        for (const player of sessionPlayers) {
          if (player.status === 'waiting') {
            players.updateProgress(player.id, { status: 'playing' });
          }
        }
      }
    }

    if (settings) {
      updatedSession = sessions.updateSettings(id, settings);
    }

    res.json({
      success: true,
      session: updatedSession || session
    });
  } catch (error) {
    console.error('Error updating session:', error);
    res.status(500).json({ error: 'Failed to update session' });
  }
});

// DELETE /api/host/session/:id - Delete session
router.delete('/session/:id', (req, res) => {
  try {
    const { id } = req.params;
    const session = sessions.getById(id);

    if (!session) {
      return res.status(404).json({ error: 'Session not found' });
    }

    sessions.delete(id);
    res.json({ success: true, message: 'Session deleted' });
  } catch (error) {
    console.error('Error deleting session:', error);
    res.status(500).json({ error: 'Failed to delete session' });
  }
});

// GET /api/host/session/:id/players - Get all players in session
router.get('/session/:id/players', (req, res) => {
  try {
    const { id } = req.params;
    const session = sessions.getById(id);

    if (!session) {
      return res.status(404).json({ error: 'Session not found' });
    }

    const sessionPlayers = players.getBySessionId(id);
    res.json({
      success: true,
      players: sessionPlayers
    });
  } catch (error) {
    console.error('Error getting players:', error);
    res.status(500).json({ error: 'Failed to get players' });
  }
});

// DELETE /api/host/session/:id/player/:pid - Kick player from session
router.delete('/session/:id/player/:pid', (req, res) => {
  try {
    const { id, pid } = req.params;
    const session = sessions.getById(id);

    if (!session) {
      return res.status(404).json({ error: 'Session not found' });
    }

    const player = players.getById(pid);
    if (!player || player.session_id !== id) {
      return res.status(404).json({ error: 'Player not found in this session' });
    }

    players.delete(pid);
    res.json({ success: true, message: 'Player kicked from session' });
  } catch (error) {
    console.error('Error kicking player:', error);
    res.status(500).json({ error: 'Failed to kick player' });
  }
});

// GET /api/host/session/:id/leaderboard - Get session leaderboard
router.get('/session/:id/leaderboard', (req, res) => {
  try {
    const { id } = req.params;
    const limit = parseInt(req.query.limit) || 10;

    const session = sessions.getById(id);
    if (!session) {
      return res.status(404).json({ error: 'Session not found' });
    }

    const leaderboard = players.getLeaderboard(id, limit);
    res.json({
      success: true,
      leaderboard
    });
  } catch (error) {
    console.error('Error getting leaderboard:', error);
    res.status(500).json({ error: 'Failed to get leaderboard' });
  }
});

module.exports = router;
