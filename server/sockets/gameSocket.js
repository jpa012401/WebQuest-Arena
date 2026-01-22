// Real-time game events
// Phase 1: Core Backend Setup - Socket.io event handlers

const { sessions, players, questions, answers, badges } = require('../database/queries');

// Realm names for display
const REALM_NAMES = {
  1: 'Foundation Village',
  2: 'Style Sanctuary',
  3: 'Box Kingdom',
  4: 'Wind Temple',
  5: 'Responsive Realm',
  6: 'Script Citadel',
  7: 'Experience Peak'
};

// Badge conditions checker
const BADGE_CONDITIONS = {
  'first-blood': (player, answerData) => {
    // First question answered correctly
    return answerData.questionIndex === 0 && answerData.isCorrect;
  },
  'speed-demon': (player, answerData, realmTime) => {
    // Complete any realm under 2 minutes (120 seconds)
    return realmTime && realmTime < 120;
  },
  'perfectionist': (player, answerData, realmTime, realmStats) => {
    // 100% on any realm
    return realmStats && realmStats.correct === realmStats.total && realmStats.total > 0;
  },
  'html-hero': (player, answerData, realmTime, realmStats) => {
    // Master Foundation Village (Realm 1) with 80%+
    return realmStats && realmStats.realm === 1 &&
           (realmStats.correct / realmStats.total) >= 0.8;
  },
  'css-sorcerer': (player, answerData, realmTime, realmStats) => {
    // Master Style Sanctuary (Realm 2) with 80%+
    return realmStats && realmStats.realm === 2 &&
           (realmStats.correct / realmStats.total) >= 0.8;
  },
  'js-warrior': (player, answerData, realmTime, realmStats) => {
    // Master Script Citadel (Realm 6) with 80%+
    return realmStats && realmStats.realm === 6 &&
           (realmStats.correct / realmStats.total) >= 0.8;
  },
  'speedrunner': (player, answerData, realmTime, realmStats, totalTime) => {
    // Finish entire quest under 15 minutes (900 seconds)
    return player.status === 'finished' && totalTime && totalTime < 900;
  },
  // Gamification badges (Step 4d)
  'combo-master': (player) => {
    // Reach maximum combo multiplier (streak of 6+)
    const streak = playerStreaks.get(player.id) || 0;
    return streak >= 6;
  },
  'quick-draw': (player, answerData) => {
    // Answer a question in under 3 seconds
    return answerData && answerData.isCorrect && answerData.timeTaken && answerData.timeTaken < 3;
  },
  'sharp-shooter': (player) => {
    // Get 5 correct answers without using hints
    const noHintsStreak = playerNoHintsStreak.get(player.id) || 0;
    return noHintsStreak >= 5;
  },
  'ice-cold': (player) => {
    // Use Time Freeze power-up 3 times
    const counts = playerPowerupCounts.get(player.id) || { timeFreeze: 0, fiftyFifty: 0, skip: 0 };
    return counts.timeFreeze >= 3;
  },
  'fifty-fifty-fan': (player) => {
    // Use 50/50 power-up 3 times
    const counts = playerPowerupCounts.get(player.id) || { timeFreeze: 0, fiftyFifty: 0, skip: 0 };
    return counts.fiftyFifty >= 3;
  },
  'skipper': (player) => {
    // Skip 5 questions using power-up
    const counts = playerPowerupCounts.get(player.id) || { timeFreeze: 0, fiftyFifty: 0, skip: 0 };
    return counts.skip >= 5;
  },
  'purist': (player, answerData, realmTime, realmStats) => {
    // Complete a realm without using hints or power-ups
    if (!realmStats || !realmStats.realm) return false;
    const key = `${player.id}_${realmStats.realm}`;
    const assistance = playerRealmAssistance.get(key) || { hints: 0, powerups: 0 };
    return assistance.hints === 0 && assistance.powerups === 0;
  },
  'hint-hunter': (player) => {
    // Use hints on 10 different questions
    const hintCount = playerHintCounts.get(player.id) || 0;
    return hintCount >= 10;
  }
};

// Track active sessions and player data in memory
const activeSessions = new Map(); // sessionId -> { players: Map, startTime, realmStartTimes }
const playerSockets = new Map(); // socketId -> { playerId, sessionId }
const playerStreaks = new Map(); // playerId -> streak count
const playerHintUsage = new Map(); // `${playerId}_${questionId}` -> hintPenalty (percentage)
const disconnectedPlayers = new Map(); // playerId -> { sessionId, disconnectedAt, reconnectTimeout }

// Gamification tracking (Step 4d)
const playerPowerupCounts = new Map(); // playerId -> { timeFreeze: 0, fiftyFifty: 0, skip: 0 }
const playerHintCounts = new Map(); // playerId -> total hint usage count
const playerNoHintsStreak = new Map(); // playerId -> consecutive correct answers without hints
const playerRealmAssistance = new Map(); // `${playerId}_${realm}` -> { hints: 0, powerups: 0 }
const playerQuickAnswers = new Map(); // playerId -> fastest answer time in seconds

// Grace period for reconnection (30 seconds)
const RECONNECT_GRACE_PERIOD = 30000;

// Performance optimization: Debounced leaderboard updates
const LEADERBOARD_THROTTLE_MS = 500; // Max update frequency: 2 per second
const leaderboardTimers = new Map(); // sessionId -> { timer, dirty }
const leaderboardCache = new Map(); // sessionId -> { data, timestamp }

// Session cleanup interval (every 5 minutes, clean sessions completed more than 1 hour ago)
const SESSION_CLEANUP_INTERVAL_MS = 5 * 60 * 1000; // 5 minutes
const SESSION_MAX_AGE_MS = 60 * 60 * 1000; // 1 hour after completion

/**
 * Clean up stale session data from memory maps
 * Removes sessions that have been completed for more than SESSION_MAX_AGE_MS
 */
function cleanupStaleSessions() {
  const now = Date.now();
  let cleanedCount = 0;

  for (const [sessionId, sessionData] of activeSessions.entries()) {
    // Check if session has been ended/completed
    const session = sessions.getById(sessionId);
    if (session && session.status === 'completed' && session.ended_at) {
      const endedAt = new Date(session.ended_at).getTime();
      if (now - endedAt > SESSION_MAX_AGE_MS) {
        // Clean up all associated memory
        activeSessions.delete(sessionId);
        leaderboardCache.delete(sessionId);

        const timerData = leaderboardTimers.get(sessionId);
        if (timerData?.timer) {
          clearTimeout(timerData.timer);
        }
        leaderboardTimers.delete(sessionId);

        // Clean up player streaks for this session
        const sessionPlayers = players.getBySessionId(sessionId);
        sessionPlayers.forEach(p => playerStreaks.delete(p.id));

        cleanedCount++;
      }
    }
  }

  if (cleanedCount > 0) {
    console.log(`[Socket] Cleaned up ${cleanedCount} stale session(s) from memory`);
  }
}

// Start periodic cleanup (will be initialized when socket is set up)
let cleanupInterval = null;

/**
 * Throttled leaderboard broadcast - batches updates to reduce socket traffic
 * @param {Server} io - Socket.io server instance
 * @param {string} sessionId - Session ID
 * @param {boolean} immediate - Force immediate broadcast (for critical events like game end)
 */
function broadcastLeaderboard(io, sessionId, immediate = false) {
  const now = Date.now();
  const cache = leaderboardCache.get(sessionId);

  // If immediate, broadcast right away
  if (immediate) {
    const leaderboard = players.getLeaderboard(sessionId, 10);
    leaderboardCache.set(sessionId, { data: leaderboard, timestamp: now });
    io.to(sessionId).emit('leaderboard:update', { rankings: leaderboard });

    // Clear any pending timer
    const timerData = leaderboardTimers.get(sessionId);
    if (timerData?.timer) {
      clearTimeout(timerData.timer);
      leaderboardTimers.delete(sessionId);
    }
    return;
  }

  // Check if we have a recent cache that's still valid
  if (cache && (now - cache.timestamp) < LEADERBOARD_THROTTLE_MS) {
    // Mark as dirty for next scheduled update
    const timerData = leaderboardTimers.get(sessionId);
    if (timerData) {
      timerData.dirty = true;
    } else {
      // Schedule a delayed update
      const timer = setTimeout(() => {
        const updatedData = leaderboardTimers.get(sessionId);
        if (updatedData?.dirty) {
          const leaderboard = players.getLeaderboard(sessionId, 10);
          leaderboardCache.set(sessionId, { data: leaderboard, timestamp: Date.now() });
          io.to(sessionId).emit('leaderboard:update', { rankings: leaderboard });
        }
        leaderboardTimers.delete(sessionId);
      }, LEADERBOARD_THROTTLE_MS);

      leaderboardTimers.set(sessionId, { timer, dirty: true });
    }
    return;
  }

  // No recent cache, broadcast immediately
  const leaderboard = players.getLeaderboard(sessionId, 10);
  leaderboardCache.set(sessionId, { data: leaderboard, timestamp: now });
  io.to(sessionId).emit('leaderboard:update', { rankings: leaderboard });
}

// Store io reference for use in helper functions
let ioInstance = null;

/**
 * Initialize Socket.io game events
 * @param {Server} io - Socket.io server instance
 */
function initializeGameSocket(io) {
  ioInstance = io;

  io.on('connection', (socket) => {
    console.log(`[Socket] Client connected: ${socket.id}`);

    // =============================================
    // HOST EVENTS
    // =============================================

    /**
     * Host creates a new session
     * Emits: session:created
     */
    socket.on('session:create', (data, callback) => {
      try {
        const { sessionId, settings } = data;
        const session = sessions.getById(sessionId);

        if (!session) {
          return callback?.({ error: 'Session not found' });
        }

        // Initialize session tracking
        activeSessions.set(sessionId, {
          players: new Map(),
          startTime: null,
          realmStartTimes: new Map(),
          settings: settings || {}
        });

        socket.join(`host:${sessionId}`);
        socket.join(sessionId);

        console.log(`[Socket] Host created session: ${sessionId}`);
        callback?.({ success: true, sessionId });
      } catch (error) {
        console.error('[Socket] session:create error:', error);
        callback?.({ error: error.message });
      }
    });

    /**
     * Host starts the game session
     * Emits: game:start to all players
     */
    socket.on('session:start', (data, callback) => {
      try {
        const { sessionId } = data;
        const session = sessions.getById(sessionId);

        if (!session) {
          return callback?.({ error: 'Session not found' });
        }

        // Update session status
        sessions.updateStatus(sessionId, 'active');

        // Get questions for this session
        const sessionData = activeSessions.get(sessionId);
        const enabledRealms = sessionData?.settings?.enabledRealms || [1, 2, 3, 4, 5, 6, 7];
        const sessionQuestions = questions.getForSession(enabledRealms);

        // Store start time
        if (sessionData) {
          sessionData.startTime = Date.now();
        }

        // Update all players to 'playing' status
        const sessionPlayers = players.getBySessionId(sessionId);
        sessionPlayers.forEach(player => {
          players.updateProgress(player.id, { status: 'playing' });
          playerStreaks.set(player.id, 0);
        });

        // Emit game start to all players in session
        io.to(sessionId).emit('game:start', {
          questions: sessionQuestions,
          settings: sessionData?.settings || {},
          startTime: Date.now()
        });

        console.log(`[Socket] Session started: ${sessionId} with ${sessionQuestions.length} questions`);
        callback?.({ success: true, questionCount: sessionQuestions.length });
      } catch (error) {
        console.error('[Socket] session:start error:', error);
        callback?.({ error: error.message });
      }
    });

    /**
     * Host pauses the game
     * Emits: game:pause to all players
     */
    socket.on('session:pause', (data, callback) => {
      try {
        const { sessionId } = data;
        sessions.updateStatus(sessionId, 'paused');

        io.to(sessionId).emit('game:pause', {
          pausedAt: Date.now()
        });

        console.log(`[Socket] Session paused: ${sessionId}`);
        callback?.({ success: true });
      } catch (error) {
        console.error('[Socket] session:pause error:', error);
        callback?.({ error: error.message });
      }
    });

    /**
     * Host resumes the game
     * Emits: game:resume to all players
     */
    socket.on('session:resume', (data, callback) => {
      try {
        const { sessionId } = data;
        sessions.updateStatus(sessionId, 'active');

        io.to(sessionId).emit('game:resume', {
          resumedAt: Date.now()
        });

        console.log(`[Socket] Session resumed: ${sessionId}`);
        callback?.({ success: true });
      } catch (error) {
        console.error('[Socket] session:resume error:', error);
        callback?.({ error: error.message });
      }
    });

    /**
     * Host ends the game
     * Emits: game:end to all players with final results
     */
    socket.on('session:end', (data, callback) => {
      try {
        const { sessionId } = data;
        sessions.updateStatus(sessionId, 'completed');

        // Get final leaderboard
        const leaderboard = players.getLeaderboard(sessionId, 100);

        io.to(sessionId).emit('game:end', {
          results: leaderboard,
          endedAt: Date.now()
        });

        // Cleanup session data and performance caches
        activeSessions.delete(sessionId);
        leaderboardCache.delete(sessionId);
        const timerData = leaderboardTimers.get(sessionId);
        if (timerData?.timer) {
          clearTimeout(timerData.timer);
        }
        leaderboardTimers.delete(sessionId);

        // Clean up player streaks for this session
        const sessionPlayers = players.getBySessionId(sessionId);
        sessionPlayers.forEach(p => playerStreaks.delete(p.id));

        console.log(`[Socket] Session ended: ${sessionId}`);
        callback?.({ success: true, results: leaderboard });
      } catch (error) {
        console.error('[Socket] session:end error:', error);
        callback?.({ error: error.message });
      }
    });

    /**
     * Host kicks a player
     * Emits: player:kicked to the specific player
     */
    socket.on('player:kick', (data, callback) => {
      try {
        const { playerId, sessionId } = data;

        // Find player's socket and emit kick event
        for (const [socketId, playerData] of playerSockets.entries()) {
          if (playerData.playerId === playerId) {
            io.to(socketId).emit('player:kicked', {
              reason: 'Removed by host'
            });
            break;
          }
        }

        // Remove player from database
        players.delete(playerId);

        // Notify others
        io.to(sessionId).emit('player:left', { playerId });

        // Broadcast updated leaderboard when player is kicked (immediate for critical event)
        broadcastLeaderboard(io, sessionId, true);

        console.log(`[Socket] Player kicked: ${playerId} from session ${sessionId}`);
        callback?.({ success: true });
      } catch (error) {
        console.error('[Socket] player:kick error:', error);
        callback?.({ error: error.message });
      }
    });

    // =============================================
    // PLAYER EVENTS
    // =============================================

    /**
     * Player joins a session
     * Emits: player:joined to host and other players
     */
    socket.on('player:join', (data, callback) => {
      try {
        const { sessionId, playerId, nickname, avatar } = data;

        const session = sessions.getById(sessionId);
        if (!session) {
          return callback?.({ error: 'Session not found' });
        }

        if (session.status !== 'waiting') {
          return callback?.({ error: 'Session already started' });
        }

        // Track player socket
        playerSockets.set(socket.id, { playerId, sessionId });

        // Join socket room
        socket.join(sessionId);

        // Initialize session if not exists
        if (!activeSessions.has(sessionId)) {
          activeSessions.set(sessionId, {
            players: new Map(),
            startTime: null,
            realmStartTimes: new Map(),
            settings: {}
          });
        }

        // Add player to session tracking
        const sessionData = activeSessions.get(sessionId);
        if (!sessionData) {
          return callback?.({ error: 'Session not found' });
        }
        sessionData.players.set(playerId, {
          socketId: socket.id,
          nickname,
          avatar,
          currentRealm: 1,
          currentQuestion: 0
        });

        // Notify host and other players
        io.to(sessionId).emit('player:joined', {
          playerId,
          nickname,
          avatar,
          playerCount: sessionData.players.size
        });

        // Send current player list to the joining player and all others in lobby
        const allPlayers = players.getBySessionId(sessionId);
        io.to(sessionId).emit('lobby:players', {
          players: allPlayers.map(p => ({
            playerId: p.id,
            nickname: p.nickname,
            avatar: p.avatar,
            status: p.status
          }))
        });

        // Broadcast updated leaderboard to all (including host) when player joins
        broadcastLeaderboard(io, sessionId);

        console.log(`[Socket] Player joined: ${nickname} (${playerId}) to session ${sessionId}`);
        callback?.({ success: true, players: allPlayers });
      } catch (error) {
        console.error('[Socket] player:join error:', error);
        callback?.({ error: error.message });
      }
    });

    /**
     * Player leaves the session voluntarily
     * Emits: player:left to host and other players
     */
    socket.on('player:leave', (data, callback) => {
      try {
        const { playerId, sessionId } = data;

        if (!playerId || !sessionId) {
          return callback?.({ error: 'Missing playerId or sessionId' });
        }

        // Remove from socket tracking
        playerSockets.delete(socket.id);

        // Remove from session tracking
        const sessionData = activeSessions.get(sessionId);
        if (sessionData) {
          sessionData.players.delete(playerId);
        }

        // Leave socket room
        socket.leave(sessionId);

        // Notify others
        io.to(sessionId).emit('player:left', { playerId });

        // Update lobby player list
        const allPlayers = players.getBySessionId(sessionId);
        io.to(sessionId).emit('lobby:players', {
          players: allPlayers.filter(p => p.id !== playerId).map(p => ({
            playerId: p.id,
            nickname: p.nickname,
            avatar: p.avatar,
            status: p.status
          }))
        });

        // Broadcast updated leaderboard when player leaves
        broadcastLeaderboard(io, sessionId);

        console.log(`[Socket] Player left: ${playerId} from session ${sessionId}`);
        callback?.({ success: true });
      } catch (error) {
        console.error('[Socket] player:leave error:', error);
        callback?.({ error: error.message });
      }
    });

    /**
     * Player submits an answer
     * Emits: player:progress to host, leaderboard:update to all
     */
    socket.on('player:answer', (data, callback) => {
      try {
        const { playerId, sessionId, questionId, answer, timeTaken } = data;

        // Validate required fields
        if (!playerId || !sessionId || !questionId) {
          return callback?.({ error: 'Missing required fields: playerId, sessionId, or questionId' });
        }

        const player = players.getById(playerId);
        if (!player) {
          return callback?.({ error: 'Player not found' });
        }

        const question = questions.getById(questionId);
        if (!question) {
          return callback?.({ error: 'Question not found' });
        }

        // Check for duplicate answer submission
        const existingAnswers = answers.getByPlayer(playerId);
        const alreadyAnswered = existingAnswers.some(a => a.question_id === questionId);
        if (alreadyAnswered) {
          return callback?.({ error: 'Question already answered', duplicate: true });
        }

        // Check if answer is correct (now returns object with partial credit info)
        const answerResult = checkAnswer(question, answer);
        const { isCorrect, partialCredit, correctCount, totalCount } = answerResult;

        // Calculate XP
        let xpEarned = 0;
        let streak = playerStreaks.get(playerId) || 0;
        let newBadges = [];

        // Track bonus calculations for client display
        let speedBonus = 0;
        let streakMultiplier = 1;
        let hintPenalty = 0;
        let isPartiallyCorrect = !isCorrect && partialCredit > 0;

        // Check if hint was used for this question
        const hintKey = `${playerId}_${questionId}`;
        const usedHintPenalty = playerHintUsage.get(hintKey);
        if (usedHintPenalty) {
          hintPenalty = usedHintPenalty;
          // Clean up hint usage after answer
          playerHintUsage.delete(hintKey);
        }

        if (isCorrect) {
          // Base XP for fully correct answer
          xpEarned = question.xp_value || 10;

          // Speed bonus (+5 XP for fast answers - under half the time limit)
          if (timeTaken < (question.time_limit / 2)) {
            speedBonus = 5;
            xpEarned += speedBonus;
          }

          // Combo system with streak multipliers
          // Multipliers: 1x (streak 1), 1.25x (2), 1.5x (3), 1.75x (4), 2x (5), 2.5x (6+)
          streak++;
          const comboMultipliers = [1, 1, 1.25, 1.5, 1.75, 2, 2.5];
          if (streak >= 2) {
            streakMultiplier = comboMultipliers[Math.min(streak, 6)];
            xpEarned = Math.floor(xpEarned * streakMultiplier);
          }
          playerStreaks.set(playerId, streak);

          // Apply hint penalty if hint was used (reduces XP by percentage)
          if (hintPenalty > 0) {
            const penaltyMultiplier = 1 - (hintPenalty / 100);
            xpEarned = Math.floor(xpEarned * penaltyMultiplier);
          }
        } else if (isPartiallyCorrect) {
          // Partial credit: award 25-50% of base XP based on correctness
          // partialCredit is 0-1, we scale to 25-50% of base XP
          const baseXp = question.xp_value || 10;
          const partialXpPercent = 0.25 + (partialCredit * 0.25); // 25% minimum, up to 50% at near-complete
          xpEarned = Math.floor(baseXp * partialXpPercent);

          // Apply hint penalty for partial credit too
          if (hintPenalty > 0) {
            const penaltyMultiplier = 1 - (hintPenalty / 100);
            xpEarned = Math.floor(xpEarned * penaltyMultiplier);
          }

          // Partial answers don't continue streak but don't reset it either
          // Keep streak as is
        } else {
          // Reset streak on completely wrong answer
          streak = 0;
          playerStreaks.set(playerId, 0);
        }

        // Save answer to database (store as correct if fully or partially correct for XP tracking)
        answers.create(sessionId, playerId, questionId, answer, isCorrect, timeTaken, xpEarned);

        // Update player XP
        if (xpEarned > 0) {
          players.addXp(playerId, xpEarned);
        }

        // Update player progress
        const currentQuestionIndex = player.current_question + 1;
        players.updateProgress(playerId, { currentQuestion: currentQuestionIndex });

        // Track no-hints streak for sharp-shooter badge
        if (isCorrect) {
          if (!usedHintPenalty) {
            // Correct answer without hint - increment no-hints streak
            const currentNoHintsStreak = playerNoHintsStreak.get(playerId) || 0;
            playerNoHintsStreak.set(playerId, currentNoHintsStreak + 1);
          } else {
            // Used hint - reset no-hints streak
            playerNoHintsStreak.set(playerId, 0);
          }
        } else {
          // Wrong answer - reset no-hints streak
          playerNoHintsStreak.set(playerId, 0);
        }

        // Check for badges
        const answerData = {
          questionIndex: player.current_question,
          isCorrect,
          realm: question.realm,
          timeTaken // Include time for quick-draw badge
        };
        newBadges = checkAndAwardBadges(playerId, player, answerData);

        // Get updated player data
        const updatedPlayer = players.getById(playerId);

        // Emit progress to host (detailed info including answer data)
        io.to(`host:${sessionId}`).emit('player:progress', {
          playerId,
          nickname: player.nickname,
          realm: updatedPlayer.current_realm,
          question: updatedPlayer.current_question,
          xp: updatedPlayer.total_xp,
          lastAnswer: {
            questionId,
            isCorrect,
            timeTaken,
            xpEarned
          }
        });

        // Broadcast race position update to all players in session
        // This allows players to see where competitors are in the race
        io.to(sessionId).emit('race:position:update', {
          playerId,
          nickname: player.nickname,
          avatar: player.avatar,
          currentRealm: updatedPlayer.current_realm,
          currentQuestion: updatedPlayer.current_question,
          totalXp: updatedPlayer.total_xp,
          status: updatedPlayer.status
        });

        // Emit XP update to player
        socket.emit('player:xp', {
          xp: updatedPlayer.total_xp,
          xpEarned,
          streak,
          isCorrect,
          isPartiallyCorrect,
          partialCredit,
          correctCount,
          totalCount,
          correctAnswer: isCorrect ? null : question.correct_answer,
          explanation: question.explanation,
          badges: newBadges
        });

        // Update leaderboard for all players (throttled for performance during rapid answers)
        broadcastLeaderboard(io, sessionId);

        const answerStatus = isCorrect ? 'Correct' : (isPartiallyCorrect ? 'Partial' : 'Wrong');
        console.log(`[Socket] Answer: ${player.nickname} - Q${questionId} - ${answerStatus} (+${xpEarned} XP)`);
        callback?.({
          success: true,
          isCorrect,
          isPartiallyCorrect,
          partialCredit,
          correctCount,
          totalCount,
          xpEarned,
          streak,
          speedBonus,
          streakMultiplier,
          hintPenalty,
          totalXp: updatedPlayer.total_xp
        });
      } catch (error) {
        console.error('[Socket] player:answer error:', error);
        callback?.({ error: error.message });
      }
    });

    /**
     * Player uses a hint for the current question
     * Records hint usage for XP penalty calculation
     */
    socket.on('player:hint', (data, callback) => {
      try {
        const { playerId, sessionId, questionId, hintPenalty } = data;

        // Validate required fields
        if (!playerId || !sessionId || !questionId) {
          return callback?.({ error: 'Missing required fields' });
        }

        // Store hint usage with penalty percentage
        const hintKey = `${playerId}_${questionId}`;
        playerHintUsage.set(hintKey, hintPenalty || 25);

        // Track hint count for hint-hunter badge
        const currentHintCount = playerHintCounts.get(playerId) || 0;
        playerHintCounts.set(playerId, currentHintCount + 1);

        // Track realm assistance for purist badge
        const question = questions.getById(questionId);
        if (question) {
          const realmKey = `${playerId}_${question.realm}`;
          const assistance = playerRealmAssistance.get(realmKey) || { hints: 0, powerups: 0 };
          assistance.hints++;
          playerRealmAssistance.set(realmKey, assistance);
        }

        // Check for hint-hunter badge
        const player = players.getById(playerId);
        if (player) {
          const newBadges = checkAndAwardBadges(playerId, player, null, null, null, null);
          if (newBadges.length > 0) {
            socket.emit('player:badges', { badges: newBadges });
          }
        }

        console.log(`[Socket] Hint used: player=${playerId}, question=${questionId}, penalty=${hintPenalty}%`);
        callback?.({ success: true, hintPenalty: hintPenalty || 25 });
      } catch (error) {
        console.error('[Socket] player:hint error:', error);
        callback?.({ error: error.message });
      }
    });

    /**
     * Player uses a power-up
     * Power-ups: timeFreeze, fiftyFifty, skip
     * XP is deducted client-side, this just logs the usage
     */
    socket.on('player:powerup', (data, callback) => {
      try {
        const { playerId, sessionId, questionId, powerupType, xpCost } = data;

        // Validate required fields
        if (!playerId || !sessionId || !powerupType) {
          return callback?.({ error: 'Missing required fields' });
        }

        // Validate power-up type
        const validPowerups = ['timeFreeze', 'fiftyFifty', 'skip'];
        if (!validPowerups.includes(powerupType)) {
          return callback?.({ error: 'Invalid power-up type' });
        }

        // Deduct XP from player (server-side verification)
        const player = players.getById(playerId);
        if (player && xpCost > 0) {
          // Verify player has enough XP
          if (player.total_xp < xpCost) {
            return callback?.({ error: 'Not enough XP for this power-up' });
          }
          // Deduct XP (negative value to subtract)
          players.addXp(playerId, -xpCost);
        }

        // Track power-up usage counts for badges
        const counts = playerPowerupCounts.get(playerId) || { timeFreeze: 0, fiftyFifty: 0, skip: 0 };
        counts[powerupType]++;
        playerPowerupCounts.set(playerId, counts);

        // Track realm assistance for purist badge
        const question = questions.getById(questionId);
        if (question) {
          const realmKey = `${playerId}_${question.realm}`;
          const assistance = playerRealmAssistance.get(realmKey) || { hints: 0, powerups: 0 };
          assistance.powerups++;
          playerRealmAssistance.set(realmKey, assistance);
        }

        // Check for power-up badges
        if (player) {
          const newBadges = checkAndAwardBadges(playerId, player, null, null, null, null);
          if (newBadges.length > 0) {
            socket.emit('player:badges', { badges: newBadges });
          }
        }

        console.log(`[Socket] Power-up used: player=${playerId}, type=${powerupType}, cost=${xpCost} XP`);
        callback?.({ success: true, powerupType, xpCost });

        // Broadcast updated leaderboard after XP deduction
        broadcastLeaderboard(io, sessionId);
      } catch (error) {
        console.error('[Socket] player:powerup error:', error);
        callback?.({ error: error.message });
      }
    });

    /**
     * Player completes a realm
     * Emits: player:realm:complete to host, checks for realm badges
     */
    socket.on('player:realm:complete', (data, callback) => {
      try {
        const { playerId, sessionId, realm, score, totalQuestions, correctAnswers, timeTaken } = data;

        const player = players.getById(playerId);
        if (!player) {
          return callback?.({ error: 'Player not found' });
        }

        // Get session settings to check enabled realms
        const sessionData = activeSessions.get(sessionId);
        const session = sessions.getById(sessionId);
        const settings = sessionData?.settings || session?.settings || {};
        const enabledRealms = settings.enabledRealms || [1, 2, 3, 4, 5, 6, 7];

        // Realm completion bonus XP
        const bonusXp = 50;
        players.addXp(playerId, bonusXp);

        // Find the next enabled realm after the current one
        // Ensure realm is a number for comparison
        const currentRealmNum = Number(realm);
        const sortedEnabledRealms = [...enabledRealms].map(Number).sort((a, b) => a - b);
        const currentRealmIndex = sortedEnabledRealms.indexOf(currentRealmNum);

        // If realm not found in enabled realms, treat as last realm
        const nextRealmIndex = currentRealmIndex >= 0 ? currentRealmIndex + 1 : sortedEnabledRealms.length;
        const nextRealm = nextRealmIndex < sortedEnabledRealms.length ? sortedEnabledRealms[nextRealmIndex] : null;
        const isFinished = nextRealm === null;

        console.log(`[Socket] Realm complete: realm=${currentRealmNum}, enabledRealms=${JSON.stringify(sortedEnabledRealms)}, nextRealm=${nextRealm}, isFinished=${isFinished}`);

        players.updateProgress(playerId, {
          currentRealm: isFinished ? realm : nextRealm,
          currentQuestion: 0,
          status: isFinished ? 'finished' : 'playing'
        });

        // Check for realm-specific badges
        const realmStats = {
          realm,
          correct: correctAnswers,
          total: totalQuestions
        };
        const newBadges = checkAndAwardBadges(playerId, player, null, timeTaken, realmStats);

        // Notify host (detailed info)
        io.to(`host:${sessionId}`).emit('player:realm:complete', {
          playerId,
          nickname: player.nickname,
          realm,
          realmName: REALM_NAMES[realm],
          score,
          timeTaken,
          nextRealm: isFinished ? null : nextRealm
        });

        // Emit to player
        socket.emit('realm:complete', {
          realm,
          realmName: REALM_NAMES[realm],
          bonusXp,
          score,
          nextRealm: isFinished ? null : nextRealm,
          badges: newBadges
        });

        // Broadcast realm completion to all players for race position sync
        // This alerts other players that someone advanced to a new realm
        const updatedPlayerData = players.getById(playerId);
        io.to(sessionId).emit('race:realm:complete', {
          playerId,
          nickname: player.nickname,
          avatar: player.avatar,
          completedRealm: realm,
          completedRealmName: REALM_NAMES[realm],
          newRealm: isFinished ? null : nextRealm,
          newRealmName: isFinished ? null : REALM_NAMES[nextRealm],
          totalXp: updatedPlayerData.total_xp,
          isFinished
        });

        if (isFinished) {
          // Player finished all realms
          io.to(`host:${sessionId}`).emit('player:finished', {
            playerId,
            nickname: player.nickname,
            finalScore: updatedPlayerData.total_xp
          });

          // Broadcast finish to all players
          io.to(sessionId).emit('race:player:finished', {
            playerId,
            nickname: player.nickname,
            avatar: player.avatar,
            finalScore: updatedPlayerData.total_xp,
            finishedAt: Date.now()
          });
        }

        console.log(`[Socket] Realm complete: ${player.nickname} finished ${REALM_NAMES[realm]}`);
        callback?.({ success: true, bonusXp, nextRealm: isFinished ? null : nextRealm });
      } catch (error) {
        console.error('[Socket] player:realm:complete error:', error);
        callback?.({ error: error.message });
      }
    });

    /**
     * Player finishes the entire quest
     * Emits: player:finished to host
     */
    socket.on('player:finish', (data, callback) => {
      try {
        const { playerId, sessionId, totalTime } = data;

        const player = players.getById(playerId);
        if (!player) {
          return callback?.({ error: 'Player not found' });
        }

        // Update player status
        players.updateProgress(playerId, { status: 'finished' });

        // Check for speedrunner badge
        const newBadges = checkAndAwardBadges(playerId, { ...player, status: 'finished' }, null, null, null, totalTime);

        const updatedPlayer = players.getById(playerId);

        // Notify host
        io.to(`host:${sessionId}`).emit('player:finished', {
          playerId,
          nickname: player.nickname,
          finalScore: updatedPlayer.total_xp,
          totalTime
        });

        // Update leaderboard (immediate for critical event)
        broadcastLeaderboard(io, sessionId, true);

        console.log(`[Socket] Player finished: ${player.nickname} with ${updatedPlayer.total_xp} XP`);
        callback?.({ success: true, finalScore: updatedPlayer.total_xp, badges: newBadges });
      } catch (error) {
        console.error('[Socket] player:finish error:', error);
        callback?.({ error: error.message });
      }
    });

    // =============================================
    // HOST CONNECTION STATUS EVENTS
    // =============================================

    /**
     * Request connection status of all players in a session (for host)
     */
    socket.on('players:connection:status', (data, callback) => {
      try {
        const { sessionId } = data;

        const session = sessions.getById(sessionId);
        if (!session) {
          return callback?.({ error: 'Session not found' });
        }

        const sessionData = activeSessions.get(sessionId);
        const allPlayers = players.getBySessionId(sessionId);

        const playerStatuses = allPlayers.map(p => {
          const sessionPlayer = sessionData?.players.get(p.id);
          const isConnected = sessionPlayer ? sessionPlayer.isConnected !== false : false;
          const disconnectedAt = sessionPlayer?.disconnectedAt || null;

          // Check if in grace period
          const isInGracePeriod = disconnectedPlayers.has(p.id);
          const gracePeriodRemaining = isInGracePeriod
            ? Math.max(0, RECONNECT_GRACE_PERIOD - (Date.now() - disconnectedPlayers.get(p.id).disconnectedAt))
            : 0;

          return {
            playerId: p.id,
            nickname: p.nickname,
            avatar: p.avatar,
            status: p.status,
            isConnected,
            disconnectedAt,
            isInGracePeriod,
            gracePeriodRemaining
          };
        });

        callback?.({
          success: true,
          players: playerStatuses
        });
      } catch (error) {
        console.error('[Socket] players:connection:status error:', error);
        callback?.({ error: error.message });
      }
    });

    // =============================================
    // RACE POSITION SYNC EVENTS
    // =============================================

    /**
     * Request current race positions for all players
     * Used for syncing race state on-demand (e.g., after reconnect or initial load)
     */
    socket.on('race:positions:request', (data, callback) => {
      try {
        const { sessionId } = data;

        const session = sessions.getById(sessionId);
        if (!session) {
          return callback?.({ error: 'Session not found' });
        }

        // Get all players' current positions
        const allPlayers = players.getBySessionId(sessionId);
        const racePositions = allPlayers.map(p => ({
          playerId: p.id,
          nickname: p.nickname,
          avatar: p.avatar,
          currentRealm: p.current_realm,
          currentQuestion: p.current_question,
          totalXp: p.total_xp,
          status: p.status
        }));

        console.log(`[Socket] Race positions requested for session ${sessionId}: ${racePositions.length} players`);
        callback?.({
          success: true,
          positions: racePositions,
          sessionStatus: session.status
        });
      } catch (error) {
        console.error('[Socket] race:positions:request error:', error);
        callback?.({ error: error.message });
      }
    });

    // =============================================
    // CONNECTION EVENTS
    // =============================================

    /**
     * Handle disconnection with grace period
     * Players can reconnect within RECONNECT_GRACE_PERIOD without losing progress
     */
    socket.on('disconnect', () => {
      const playerSocketData = playerSockets.get(socket.id);

      if (playerSocketData) {
        const { playerId, sessionId } = playerSocketData;

        // Get player info for notification
        const player = players.getById(playerId);
        const playerNickname = player?.nickname || 'Unknown';

        // Check if the session is active (game in progress)
        const session = sessions.getById(sessionId);
        const isGameActive = session && (session.status === 'active' || session.status === 'paused');

        // Remove socket mapping
        playerSockets.delete(socket.id);

        // Update session tracking - mark as disconnected but don't remove
        const sessionData = activeSessions.get(sessionId);
        if (sessionData && sessionData.players.has(playerId)) {
          const playerInfo = sessionData.players.get(playerId);
          playerInfo.socketId = null;
          playerInfo.isConnected = false;
          playerInfo.disconnectedAt = Date.now();
        }

        // Notify host and others about disconnection
        io.to(sessionId).emit('player:disconnected', {
          playerId,
          nickname: playerNickname,
          socketId: socket.id,
          gracePeriod: isGameActive ? RECONNECT_GRACE_PERIOD : 0
        });

        console.log(`[Socket] Player disconnected: ${playerNickname} (${playerId}) from session ${sessionId}`);

        // If game is active, set up grace period timer
        if (isGameActive) {
          // Clear any existing reconnect timeout for this player
          const existingTimeout = disconnectedPlayers.get(playerId);
          if (existingTimeout && existingTimeout.reconnectTimeout) {
            clearTimeout(existingTimeout.reconnectTimeout);
          }

          // Set up grace period timeout
          const reconnectTimeout = setTimeout(() => {
            // Check if player has reconnected
            const stillDisconnected = disconnectedPlayers.get(playerId);
            if (stillDisconnected) {
              console.log(`[Socket] Grace period expired for player ${playerId}, removing from session`);

              // Remove from disconnected tracking
              disconnectedPlayers.delete(playerId);

              // Remove from session tracking
              const sessionData = activeSessions.get(sessionId);
              if (sessionData) {
                sessionData.players.delete(playerId);
              }

              // Notify about permanent disconnection
              io.to(sessionId).emit('player:timeout', {
                playerId,
                nickname: playerNickname
              });

              // Update leaderboard (immediate for critical event)
              broadcastLeaderboard(io, sessionId, true);
            }
          }, RECONNECT_GRACE_PERIOD);

          // Track the disconnected player with timeout
          disconnectedPlayers.set(playerId, {
            sessionId,
            disconnectedAt: Date.now(),
            reconnectTimeout,
            nickname: playerNickname
          });
        } else {
          // If game not active (in lobby), remove from session immediately
          if (sessionData) {
            sessionData.players.delete(playerId);
          }

          // Update lobby players list
          const allPlayers = players.getBySessionId(sessionId);
          io.to(sessionId).emit('lobby:players', {
            players: allPlayers.map(p => ({
              playerId: p.id,
              nickname: p.nickname,
              avatar: p.avatar,
              status: p.status
            }))
          });

          // Update leaderboard
          broadcastLeaderboard(io, sessionId);
        }
      } else {
        console.log(`[Socket] Client disconnected: ${socket.id}`);
      }
    });

    /**
     * Handle reconnection attempt
     * Clears grace period timeout and restores player to active state
     */
    socket.on('player:reconnect', (data, callback) => {
      try {
        const { playerId, sessionId } = data;

        const player = players.getById(playerId);
        const session = sessions.getById(sessionId);

        if (!player || !session) {
          return callback?.({ error: 'Invalid reconnection data' });
        }

        // Clear any pending disconnect timeout (grace period)
        const disconnectedData = disconnectedPlayers.get(playerId);
        if (disconnectedData) {
          if (disconnectedData.reconnectTimeout) {
            clearTimeout(disconnectedData.reconnectTimeout);
          }
          disconnectedPlayers.delete(playerId);
          console.log(`[Socket] Player reconnected within grace period: ${player.nickname} (${playerId})`);
        }

        // Re-join socket room
        socket.join(sessionId);
        playerSockets.set(socket.id, { playerId, sessionId });

        // Initialize session data if not exists
        if (!activeSessions.has(sessionId)) {
          // Safely parse session settings with error handling
          let parsedSettings = {};
          if (session.settings) {
            try {
              parsedSettings = typeof session.settings === 'string'
                ? JSON.parse(session.settings)
                : session.settings;
            } catch (parseError) {
              console.warn(`[Socket] Failed to parse session settings for ${sessionId}:`, parseError.message);
            }
          }
          activeSessions.set(sessionId, {
            players: new Map(),
            startTime: null,
            realmStartTimes: new Map(),
            settings: parsedSettings
          });
        }

        // Update session tracking - mark as connected
        const sessionData = activeSessions.get(sessionId);
        if (!sessionData) {
          return callback?.({ error: 'Session not found' });
        }
        sessionData.players.set(playerId, {
          socketId: socket.id,
          nickname: player.nickname,
          avatar: player.avatar,
          currentRealm: player.current_realm,
          currentQuestion: player.current_question,
          isConnected: true,
          disconnectedAt: null
        });

        // Notify host and other players
        io.to(sessionId).emit('player:reconnected', {
          playerId,
          nickname: player.nickname,
          avatar: player.avatar
        });

        // Send current game state to player
        const settings = sessionData?.settings || {};
        const enabledRealms = settings.enabledRealms || [1, 2, 3, 4, 5, 6, 7];
        const sessionQuestions = questions.getForSession(enabledRealms);
        const leaderboard = players.getLeaderboard(sessionId, 10);

        // Get all players' current positions for race sync
        const allPlayers = players.getBySessionId(sessionId);
        const racePositions = allPlayers.map(p => ({
          playerId: p.id,
          nickname: p.nickname,
          avatar: p.avatar,
          currentRealm: p.current_realm,
          currentQuestion: p.current_question,
          totalXp: p.total_xp,
          status: p.status,
          isConnected: sessionData.players.has(p.id) ? sessionData.players.get(p.id).isConnected !== false : true
        }));

        // Get player's current streak if any
        const currentStreak = playerStreaks.get(playerId) || 0;

        console.log(`[Socket] Player reconnected: ${player.nickname} (${playerId})`);
        callback?.({
          success: true,
          player: {
            ...player,
            currentStreak
          },
          session,
          questions: sessionQuestions,
          leaderboard,
          racePositions,
          gameStatus: session.status,
          settings
        });
      } catch (error) {
        console.error('[Socket] player:reconnect error:', error);
        callback?.({ error: error.message });
      }
    });
  });

  // Start periodic session cleanup
  if (cleanupInterval) {
    clearInterval(cleanupInterval);
  }
  cleanupInterval = setInterval(cleanupStaleSessions, SESSION_CLEANUP_INTERVAL_MS);
  console.log('[Socket] Session cleanup scheduled every 5 minutes');

  console.log('[Socket] Game socket events initialized');
}

/**
 * Shutdown cleanup - clears intervals and memory
 * Call this during graceful shutdown
 */
function shutdownGameSocket() {
  if (cleanupInterval) {
    clearInterval(cleanupInterval);
    cleanupInterval = null;
  }

  // Clear all timers
  for (const [, timerData] of leaderboardTimers.entries()) {
    if (timerData?.timer) {
      clearTimeout(timerData.timer);
    }
  }
  leaderboardTimers.clear();

  // Clear all timeout handles from disconnected players
  for (const [, data] of disconnectedPlayers.entries()) {
    if (data.reconnectTimeout) {
      clearTimeout(data.reconnectTimeout);
    }
  }
  disconnectedPlayers.clear();

  // Clear other maps
  activeSessions.clear();
  playerSockets.clear();
  playerStreaks.clear();
  playerHintUsage.clear();
  leaderboardCache.clear();

  // Clear gamification tracking maps (Step 4d)
  playerPowerupCounts.clear();
  playerHintCounts.clear();
  playerNoHintsStreak.clear();
  playerRealmAssistance.clear();
  playerQuickAnswers.clear();

  console.log('[Socket] Game socket shutdown complete');
}

/**
 * Check if player answer is correct
 * Returns: { isCorrect: boolean, partialCredit: number (0-1), correctCount: number, totalCount: number }
 * For simple types: isCorrect is true/false, partialCredit is 1 or 0
 * For partial credit types: partialCredit is the percentage (0-1) of correct items
 */
function checkAnswer(question, givenAnswer) {
  const correctAnswer = String(question.correct_answer || '').toLowerCase().trim();
  const playerAnswer = String(givenAnswer || '').toLowerCase().trim();
  const supportsPartialCredit = question.partial_credit === 1 || question.partial_credit === true;

  // For code completion questions, may have multiple parts
  if (question.type === 'code') {
    const correctParts = correctAnswer.split(',').map(p => p.trim());
    const answerParts = playerAnswer.split(',').map(p => p.trim());

    if (supportsPartialCredit) {
      let correctCount = 0;
      correctParts.forEach((part, i) => {
        if (answerParts[i] === part) correctCount++;
      });
      const partialCredit = correctParts.length > 0 ? correctCount / correctParts.length : 0;
      return {
        isCorrect: partialCredit === 1,
        partialCredit,
        correctCount,
        totalCount: correctParts.length
      };
    }

    const isCorrect = correctParts.every((part, i) => answerParts[i] === part);
    return { isCorrect, partialCredit: isCorrect ? 1 : 0, correctCount: isCorrect ? correctParts.length : 0, totalCount: correctParts.length };
  }

  // For drag-drop, check order with optional partial credit
  if (question.type === 'dragdrop') {
    if (supportsPartialCredit) {
      const correctParts = correctAnswer.split(',').map(p => p.trim());
      const playerParts = playerAnswer.split(',').map(p => p.trim());
      let correctCount = 0;
      correctParts.forEach((part, i) => {
        if (playerParts[i] === part) correctCount++;
      });
      const partialCredit = correctParts.length > 0 ? correctCount / correctParts.length : 0;
      return {
        isCorrect: partialCredit === 1,
        partialCredit,
        correctCount,
        totalCount: correctParts.length
      };
    }
    const isCorrect = correctAnswer === playerAnswer;
    return { isCorrect, partialCredit: isCorrect ? 1 : 0, correctCount: isCorrect ? 1 : 0, totalCount: 1 };
  }

  // For spot-error, compare line numbers (both should be numeric strings)
  // With multi_select, supports multiple error lines
  if (question.type === 'spoterror') {
    if (question.multi_select) {
      const correctLines = correctAnswer.split(',').map(p => p.trim()).sort();
      const playerLines = playerAnswer.split(',').map(p => p.trim()).sort();

      if (supportsPartialCredit) {
        let correctCount = 0;
        playerLines.forEach(line => {
          if (correctLines.includes(line)) correctCount++;
        });
        // Penalize for extra wrong selections
        const wrongSelections = playerLines.filter(line => !correctLines.includes(line)).length;
        const adjustedCorrect = Math.max(0, correctCount - wrongSelections);
        const partialCredit = correctLines.length > 0 ? adjustedCorrect / correctLines.length : 0;
        return {
          isCorrect: partialCredit === 1,
          partialCredit: Math.max(0, Math.min(1, partialCredit)),
          correctCount,
          totalCount: correctLines.length
        };
      }

      const isCorrect = correctLines.join(',') === playerLines.join(',');
      return { isCorrect, partialCredit: isCorrect ? 1 : 0, correctCount: isCorrect ? correctLines.length : 0, totalCount: correctLines.length };
    }
    const isCorrect = correctAnswer === playerAnswer;
    return { isCorrect, partialCredit: isCorrect ? 1 : 0, correctCount: isCorrect ? 1 : 0, totalCount: 1 };
  }

  // For output prediction, standard comparison (player selects the expected output)
  if (question.type === 'outputpredict') {
    const isCorrect = correctAnswer === playerAnswer;
    return { isCorrect, partialCredit: isCorrect ? 1 : 0, correctCount: isCorrect ? 1 : 0, totalCount: 1 };
  }

  // For matching pairs, check if all pairs are correctly matched
  // Answer format: comma-separated right values in order of left items
  if (question.type === 'matching') {
    const correctPairs = correctAnswer.split(',').map(p => p.trim());
    const playerPairs = playerAnswer.split(',').map(p => p.trim());

    // Count correct matches
    let correctCount = 0;
    correctPairs.forEach((correct, index) => {
      if (playerPairs[index] === correct) correctCount++;
    });

    if (supportsPartialCredit) {
      const partialCredit = correctPairs.length > 0 ? correctCount / correctPairs.length : 0;
      return {
        isCorrect: partialCredit === 1,
        partialCredit,
        correctCount,
        totalCount: correctPairs.length
      };
    }

    const isCorrect = correctCount === correctPairs.length;
    return { isCorrect, partialCredit: isCorrect ? 1 : 0, correctCount, totalCount: correctPairs.length };
  }

  // For multi-blanks, check each blank answer
  // Answer format: comma-separated values for each blank
  if (question.type === 'multiblanks') {
    const correctParts = correctAnswer.split(',').map(p => p.trim());
    const playerParts = playerAnswer.split(',').map(p => p.trim());

    // Count correct blanks
    let correctCount = 0;
    correctParts.forEach((correct, index) => {
      if (playerParts[index] === correct) correctCount++;
    });

    if (supportsPartialCredit) {
      const partialCredit = correctParts.length > 0 ? correctCount / correctParts.length : 0;
      return {
        isCorrect: partialCredit === 1,
        partialCredit,
        correctCount,
        totalCount: correctParts.length
      };
    }

    const isCorrect = correctCount === correctParts.length;
    return { isCorrect, partialCredit: isCorrect ? 1 : 0, correctCount, totalCount: correctParts.length };
  }

  // For visual match, standard comparison (player selects the CSS option that matches the visual)
  if (question.type === 'visualmatch') {
    const isCorrect = correctAnswer === playerAnswer;
    return { isCorrect, partialCredit: isCorrect ? 1 : 0, correctCount: isCorrect ? 1 : 0, totalCount: 1 };
  }

  // Standard comparison (MCQ, true/false)
  const isCorrect = correctAnswer === playerAnswer;
  return { isCorrect, partialCredit: isCorrect ? 1 : 0, correctCount: isCorrect ? 1 : 0, totalCount: 1 };
}

/**
 * Check and award badges to player
 */
function checkAndAwardBadges(playerId, player, answerData, realmTime, realmStats, totalTime) {
  const earnedBadges = [];

  for (const [badgeId, checkFn] of Object.entries(BADGE_CONDITIONS)) {
    try {
      if (checkFn(player, answerData, realmTime, realmStats, totalTime)) {
        // Try to award badge (will be ignored if already earned)
        const result = badges.awardToPlayer(playerId, badgeId);
        if (result.changes > 0) {
          const badge = badges.getById(badgeId);
          earnedBadges.push(badge);
          console.log(`[Badge] Awarded ${badgeId} to player ${playerId}`);
        }
      }
    } catch (e) {
      // Badge check failed, log for debugging and continue
      console.warn(`[Badge] Check failed for ${badgeId} on player ${playerId}:`, e.message);
    }
  }

  return earnedBadges;
}

module.exports = { initializeGameSocket, shutdownGameSocket };
