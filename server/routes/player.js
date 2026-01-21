// Player endpoints
// Phase 1: Core Backend Setup - Player API routes

const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { sessions, players, questions, answers } = require('../database/queries');

const router = express.Router();

// POST /api/player/join - Join a session
router.post('/join', (req, res) => {
  try {
    const { sessionId, nickname, avatar } = req.body;

    if (!sessionId || typeof sessionId !== 'string') {
      return res.status(400).json({ error: 'Session ID (room code) is required' });
    }

    if (!nickname || typeof nickname !== 'string' || nickname.trim().length === 0) {
      return res.status(400).json({ error: 'Nickname is required' });
    }

    if (nickname.trim().length > 20) {
      return res.status(400).json({ error: 'Nickname must be 20 characters or less' });
    }

    const session = sessions.getById(sessionId.toUpperCase());
    if (!session) {
      return res.status(404).json({ error: 'Session not found. Check your room code.' });
    }

    // Check if session allows joining
    if (session.status === 'completed') {
      return res.status(400).json({ error: 'This session has already ended' });
    }

    if (session.status !== 'waiting' && !session.settings?.allowLateJoin) {
      return res.status(400).json({ error: 'This session has already started and does not allow late joining' });
    }

    // Check for duplicate nickname in session
    const existingPlayers = players.getBySessionId(session.id);
    const nicknameExists = existingPlayers.some(
      p => p.nickname.toLowerCase() === nickname.trim().toLowerCase()
    );

    if (nicknameExists) {
      return res.status(400).json({ error: 'This nickname is already taken in this session' });
    }

    // Create the player
    const playerId = uuidv4();
    const player = players.create(playerId, session.id, nickname.trim(), avatar || null);

    // Get questions for this session based on enabled realms
    const enabledRealms = session.settings?.enabledRealms || [1, 2, 3, 4, 5, 6, 7];
    const sessionQuestions = questions.getForSession(enabledRealms);

    res.status(201).json({
      success: true,
      player: {
        id: player.id,
        nickname: player.nickname,
        avatar: player.avatar,
        sessionId: session.id
      },
      session: {
        id: session.id,
        name: session.name,
        status: session.status,
        settings: session.settings
      },
      totalQuestions: sessionQuestions.length
    });
  } catch (error) {
    console.error('Error joining session:', error);
    res.status(500).json({ error: 'Failed to join session' });
  }
});

// GET /api/player/progress/:id - Get player progress
router.get('/progress/:id', (req, res) => {
  try {
    const { id } = req.params;
    const player = players.getById(id);

    if (!player) {
      return res.status(404).json({ error: 'Player not found' });
    }

    const session = sessions.getById(player.session_id);
    const playerAnswers = answers.getByPlayer(id);
    const enabledRealms = session?.settings?.enabledRealms || [1, 2, 3, 4, 5, 6, 7];
    const totalQuestions = questions.getForSession(enabledRealms).length;

    res.json({
      success: true,
      player: {
        id: player.id,
        nickname: player.nickname,
        avatar: player.avatar,
        currentRealm: player.current_realm,
        currentQuestion: player.current_question,
        totalXp: player.total_xp,
        status: player.status
      },
      progress: {
        answeredCount: playerAnswers.length,
        correctCount: playerAnswers.filter(a => a.is_correct).length,
        totalQuestions
      },
      sessionStatus: session?.status || 'unknown'
    });
  } catch (error) {
    console.error('Error getting player progress:', error);
    res.status(500).json({ error: 'Failed to get player progress' });
  }
});

// POST /api/player/answer - Submit an answer
router.post('/answer', (req, res) => {
  try {
    const { playerId, questionId, answer, timeTaken } = req.body;

    if (!playerId || !questionId || answer === undefined) {
      return res.status(400).json({ error: 'playerId, questionId, and answer are required' });
    }

    const player = players.getById(playerId);
    if (!player) {
      return res.status(404).json({ error: 'Player not found' });
    }

    const session = sessions.getById(player.session_id);
    if (!session || session.status !== 'active') {
      return res.status(400).json({ error: 'Game is not currently active' });
    }

    const question = questions.getById(questionId);
    if (!question) {
      return res.status(404).json({ error: 'Question not found' });
    }

    // Check if player has already answered this question
    const existingAnswers = answers.getByPlayer(playerId);
    const alreadyAnswered = existingAnswers.some(a => a.question_id === questionId);
    if (alreadyAnswered) {
      return res.status(400).json({ error: 'Question already answered' });
    }

    // Determine if answer is correct
    const givenAnswer = String(answer).trim();
    const correctAnswer = String(question.correct_answer).trim();
    const isCorrect = givenAnswer.toLowerCase() === correctAnswer.toLowerCase();

    // Calculate XP
    let xpEarned = 0;
    if (isCorrect) {
      xpEarned = question.xp_value || 10;

      // Speed bonus: if answered in less than half the time limit, add 5 XP
      if (timeTaken && question.time_limit && timeTaken < question.time_limit / 2) {
        xpEarned += 5;
      }
    }

    // Record the answer
    const answerRecord = answers.create(
      player.session_id,
      playerId,
      questionId,
      givenAnswer,
      isCorrect,
      timeTaken || null,
      xpEarned
    );

    // Update player XP and progress
    if (xpEarned > 0) {
      players.addXp(playerId, xpEarned);
    }

    // Get updated player data
    const updatedPlayer = players.getById(playerId);

    res.json({
      success: true,
      result: {
        isCorrect,
        correctAnswer: question.correct_answer,
        explanation: question.explanation,
        xpEarned,
        totalXp: updatedPlayer.total_xp
      }
    });
  } catch (error) {
    console.error('Error submitting answer:', error);
    res.status(500).json({ error: 'Failed to submit answer' });
  }
});

// PUT /api/player/progress/:id - Update player progress (realm/question position)
router.put('/progress/:id', (req, res) => {
  try {
    const { id } = req.params;
    const { currentRealm, currentQuestion, status } = req.body;

    const player = players.getById(id);
    if (!player) {
      return res.status(404).json({ error: 'Player not found' });
    }

    const updatedPlayer = players.updateProgress(id, {
      currentRealm,
      currentQuestion,
      status
    });

    res.json({
      success: true,
      player: {
        id: updatedPlayer.id,
        nickname: updatedPlayer.nickname,
        currentRealm: updatedPlayer.current_realm,
        currentQuestion: updatedPlayer.current_question,
        totalXp: updatedPlayer.total_xp,
        status: updatedPlayer.status
      }
    });
  } catch (error) {
    console.error('Error updating player progress:', error);
    res.status(500).json({ error: 'Failed to update progress' });
  }
});

// GET /api/player/review/:id - Get review data for a player
router.get('/review/:id', (req, res) => {
  try {
    const { id } = req.params;
    const player = players.getById(id);

    if (!player) {
      return res.status(404).json({ error: 'Player not found' });
    }

    const reviewData = answers.getPlayerReview(id);
    const session = sessions.getById(player.session_id);

    // Group answers by realm
    const realmSummary = {};
    for (const answer of reviewData) {
      if (!realmSummary[answer.realm]) {
        realmSummary[answer.realm] = {
          total: 0,
          correct: 0,
          xpEarned: 0
        };
      }
      realmSummary[answer.realm].total++;
      if (answer.is_correct) {
        realmSummary[answer.realm].correct++;
      }
      realmSummary[answer.realm].xpEarned += answer.xp_earned || 0;
    }

    // Calculate overall stats
    const totalQuestions = reviewData.length;
    const correctAnswers = reviewData.filter(a => a.is_correct).length;
    const incorrectAnswers = totalQuestions - correctAnswers;

    res.json({
      success: true,
      player: {
        id: player.id,
        nickname: player.nickname,
        totalXp: player.total_xp
      },
      session: {
        id: session?.id,
        name: session?.name
      },
      summary: {
        totalQuestions,
        correctAnswers,
        incorrectAnswers,
        accuracy: totalQuestions > 0 ? Math.round((correctAnswers / totalQuestions) * 100) : 0
      },
      realmSummary,
      answers: reviewData
    });
  } catch (error) {
    console.error('Error getting review data:', error);
    res.status(500).json({ error: 'Failed to get review data' });
  }
});

// GET /api/player/questions/:playerId - Get questions for player's session
router.get('/questions/:playerId', (req, res) => {
  try {
    const { playerId } = req.params;
    const player = players.getById(playerId);

    if (!player) {
      return res.status(404).json({ error: 'Player not found' });
    }

    const session = sessions.getById(player.session_id);
    if (!session) {
      return res.status(404).json({ error: 'Session not found' });
    }

    const enabledRealms = session.settings?.enabledRealms || [1, 2, 3, 4, 5, 6, 7];
    const sessionQuestions = questions.getForSession(enabledRealms);

    // Remove correct answers from response (don't send to client)
    const safeQuestions = sessionQuestions.map(q => ({
      id: q.id,
      realm: q.realm,
      type: q.type,
      difficulty: q.difficulty,
      question: q.question,
      options: q.options,
      code_snippet: q.code_snippet,
      xp_value: q.xp_value,
      time_limit: q.time_limit
    }));

    res.json({
      success: true,
      questions: safeQuestions,
      totalByRealm: enabledRealms.map(realm => ({
        realm,
        count: safeQuestions.filter(q => q.realm === realm).length
      }))
    });
  } catch (error) {
    console.error('Error getting questions:', error);
    res.status(500).json({ error: 'Failed to get questions' });
  }
});

module.exports = router;
