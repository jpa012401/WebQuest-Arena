/**
 * Load Test Script for WebQuest Arena
 * Tests concurrent user gameplay with 5-15 simulated players
 *
 * Run: node test/load-test.js [numPlayers] [serverUrl]
 * Example: node test/load-test.js 10 http://localhost:3000
 */

const { io } = require('socket.io-client');
const http = require('http');
const https = require('https');

// Configuration
const NUM_PLAYERS = parseInt(process.argv[2]) || 10;
const SERVER_URL = process.argv[3] || 'http://localhost:3000';

// Test state
const testResults = {
  playersJoined: 0,
  playersFinished: 0,
  totalAnswers: 0,
  correctAnswers: 0,
  totalXpEarned: 0,
  errors: [],
  startTime: null,
  endTime: null,
  answerLatencies: [],
  connectionTimes: [],
  leaderboardUpdates: 0
};

// Player names for simulation
const PLAYER_NAMES = [
  'PixelMaster', 'CodeNinja', 'ByteWizard', 'HtmlHero', 'CssKnight',
  'JsWarrior', 'WebDragon', 'DataMage', 'StackOverlord', 'BugSlayer',
  'SyntaxSage', 'LoopLord', 'ArrayKing', 'FuncMaster', 'DomDestroyer'
];

const AVATARS = ['🧙', '🦸', '🧝', '🤖', '🎮', '⚔️', '🛡️', '🐉', '🔮', '⚡', '🎯', '🏆'];

// Helper to make HTTP requests
function httpRequest(method, url, data = null) {
  return new Promise((resolve, reject) => {
    const parsedUrl = new URL(url);
    const isHttps = parsedUrl.protocol === 'https:';
    const lib = isHttps ? https : http;

    const options = {
      hostname: parsedUrl.hostname,
      port: parsedUrl.port || (isHttps ? 443 : 80),
      path: parsedUrl.pathname + parsedUrl.search,
      method,
      headers: {
        'Content-Type': 'application/json'
      }
    };

    const req = lib.request(options, (res) => {
      let body = '';
      res.on('data', chunk => body += chunk);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, data: JSON.parse(body) });
        } catch {
          resolve({ status: res.statusCode, data: body });
        }
      });
    });

    req.on('error', reject);

    if (data) {
      req.write(JSON.stringify(data));
    }
    req.end();
  });
}

// Simulate a single player
async function simulatePlayer(playerIndex, sessionId, questions) {
  const connectionStart = Date.now();
  const nickname = `${PLAYER_NAMES[playerIndex % PLAYER_NAMES.length]}${playerIndex + 1}`;
  const avatar = AVATARS[playerIndex % AVATARS.length];

  return new Promise((resolve, reject) => {
    const socket = io(SERVER_URL, {
      transports: ['websocket'],
      reconnection: true,
      reconnectionAttempts: 3,
      timeout: 10000
    });

    let playerId = null;
    let currentQuestionIndex = 0;
    let currentRealm = 1;
    let playerXp = 0;
    let isFinished = false;
    let gameStarted = false;
    let questionsData = questions;

    // Timeout for player completion
    const playerTimeout = setTimeout(() => {
      if (!isFinished) {
        testResults.errors.push(`Player ${nickname} timed out after 5 minutes`);
        socket.disconnect();
        resolve({ success: false, reason: 'timeout' });
      }
    }, 300000); // 5 minute timeout

    socket.on('connect', async () => {
      testResults.connectionTimes.push(Date.now() - connectionStart);
      console.log(`[${nickname}] Connected to server`);

      // Join session via API
      try {
        const joinResponse = await httpRequest('POST', `${SERVER_URL}/api/player/join`, {
          sessionId,
          nickname,
          avatar
        });

        if (joinResponse.status === 201) {
          playerId = joinResponse.data.player.id;

          // Join socket room
          socket.emit('player:join', {
            sessionId,
            playerId,
            nickname,
            avatar
          }, (response) => {
            if (response?.success) {
              testResults.playersJoined++;
              console.log(`[${nickname}] Joined session (${testResults.playersJoined}/${NUM_PLAYERS})`);
            } else {
              testResults.errors.push(`[${nickname}] Socket join failed: ${response?.error}`);
            }
          });
        } else {
          testResults.errors.push(`[${nickname}] API join failed: ${JSON.stringify(joinResponse.data)}`);
          socket.disconnect();
          clearTimeout(playerTimeout);
          resolve({ success: false, reason: 'join_failed' });
        }
      } catch (err) {
        testResults.errors.push(`[${nickname}] Join error: ${err.message}`);
        socket.disconnect();
        clearTimeout(playerTimeout);
        resolve({ success: false, reason: 'join_error' });
      }
    });

    socket.on('game:start', (data) => {
      console.log(`[${nickname}] Game started! ${data.questions?.length || 'unknown'} questions`);
      gameStarted = true;
      if (data.questions) {
        questionsData = data.questions;
      }
      // Start answering questions with slight delay for realism
      setTimeout(() => answerNextQuestion(), Math.random() * 2000 + 500);
    });

    socket.on('player:xp', (data) => {
      playerXp = data.xp;
      if (data.xpEarned > 0) {
        testResults.totalXpEarned += data.xpEarned;
      }
    });

    socket.on('leaderboard:update', () => {
      testResults.leaderboardUpdates++;
    });

    socket.on('game:end', () => {
      console.log(`[${nickname}] Game ended by host`);
      finishPlayer();
    });

    socket.on('player:kicked', () => {
      console.log(`[${nickname}] Was kicked from session`);
      testResults.errors.push(`[${nickname}] Was kicked`);
      clearTimeout(playerTimeout);
      socket.disconnect();
      resolve({ success: false, reason: 'kicked' });
    });

    socket.on('disconnect', () => {
      if (!isFinished) {
        console.log(`[${nickname}] Disconnected unexpectedly`);
      }
    });

    socket.on('connect_error', (err) => {
      testResults.errors.push(`[${nickname}] Connection error: ${err.message}`);
    });

    function answerNextQuestion() {
      if (!gameStarted || isFinished || !questionsData || currentQuestionIndex >= questionsData.length) {
        if (!isFinished && currentQuestionIndex >= questionsData.length) {
          finishPlayer();
        }
        return;
      }

      const question = questionsData[currentQuestionIndex];
      if (!question) {
        finishPlayer();
        return;
      }

      // Detect realm change
      if (question.realm !== currentRealm) {
        const prevRealm = currentRealm;
        currentRealm = question.realm;

        // Emit realm complete
        socket.emit('player:realm:complete', {
          playerId,
          sessionId,
          realm: prevRealm,
          score: 100,
          totalQuestions: 10,
          correctAnswers: 8,
          timeTaken: 60
        });
      }

      // Simulate thinking time (0.5-3 seconds)
      const thinkTime = Math.random() * 2500 + 500;

      setTimeout(() => {
        // Generate answer (70% chance of correct answer for realistic test)
        let answer;
        const shouldBeCorrect = Math.random() < 0.7;

        if (shouldBeCorrect) {
          answer = question.correct_answer;
        } else {
          // Give wrong answer based on question type
          if (question.type === 'mcq' && question.options) {
            const options = typeof question.options === 'string'
              ? JSON.parse(question.options)
              : question.options;
            const wrongOptions = options.filter(o => o !== question.correct_answer);
            answer = wrongOptions[Math.floor(Math.random() * wrongOptions.length)] || options[0];
          } else if (question.type === 'truefalse') {
            answer = question.correct_answer === 'True' ? 'False' : 'True';
          } else {
            answer = 'wrong_answer';
          }
        }

        const answerStart = Date.now();

        socket.emit('player:answer', {
          playerId,
          sessionId,
          questionId: question.id,
          answer,
          timeTaken: Math.floor(thinkTime / 1000)
        }, (response) => {
          const latency = Date.now() - answerStart;
          testResults.answerLatencies.push(latency);
          testResults.totalAnswers++;

          if (response?.isCorrect) {
            testResults.correctAnswers++;
          }

          currentQuestionIndex++;

          // Continue to next question
          if (currentQuestionIndex < questionsData.length) {
            answerNextQuestion();
          } else {
            finishPlayer();
          }
        });
      }, thinkTime);
    }

    function finishPlayer() {
      if (isFinished) return;
      isFinished = true;

      socket.emit('player:finish', {
        playerId,
        sessionId,
        totalTime: Math.floor((Date.now() - testResults.startTime) / 1000)
      }, () => {
        testResults.playersFinished++;
        console.log(`[${nickname}] Finished! XP: ${playerXp} (${testResults.playersFinished}/${NUM_PLAYERS} done)`);
        clearTimeout(playerTimeout);
        socket.disconnect();
        resolve({
          success: true,
          nickname,
          xp: playerXp,
          answers: currentQuestionIndex
        });
      });
    }
  });
}

// Create a host session and manage the game
async function createHostSession() {
  console.log('\n📡 Creating host session...');

  // Create session via API
  const sessionName = `LoadTest_${Date.now()}`;
  const response = await httpRequest('POST', `${SERVER_URL}/api/host/session`, {
    name: sessionName,
    settings: {
      enabledRealms: [1, 2, 3, 4, 5, 6, 7],
      timeLimit: 30,
      showLeaderboard: true
    }
  });

  if (response.status !== 201) {
    throw new Error(`Failed to create session: ${JSON.stringify(response.data)}`);
  }

  const session = response.data.session;
  console.log(`✅ Session created: ${session.room_code} (ID: ${session.id})`);

  // Get questions for later
  const questionsResponse = await httpRequest('GET', `${SERVER_URL}/api/questions`);
  const questions = questionsResponse.data.questions || [];
  console.log(`📚 ${questions.length} questions available`);

  // Connect host socket
  return new Promise((resolve, reject) => {
    const hostSocket = io(SERVER_URL, {
      transports: ['websocket'],
      reconnection: false
    });

    hostSocket.on('connect', () => {
      console.log('👑 Host connected');

      // Register as host
      hostSocket.emit('session:create', {
        sessionId: session.id,
        settings: session.settings
      });

      resolve({ session, hostSocket, questions });
    });

    hostSocket.on('connect_error', (err) => {
      reject(new Error(`Host connection failed: ${err.message}`));
    });
  });
}

// Start the game as host
async function startGame(hostSocket, sessionId) {
  return new Promise((resolve) => {
    console.log('\n🎮 Starting game...');

    hostSocket.emit('session:start', { sessionId }, (response) => {
      if (response?.success) {
        console.log(`✅ Game started with ${response.questionCount} questions`);
        resolve(true);
      } else {
        console.log(`❌ Failed to start game: ${response?.error}`);
        resolve(false);
      }
    });
  });
}

// End the game as host
async function endGame(hostSocket, sessionId) {
  return new Promise((resolve) => {
    hostSocket.emit('session:end', { sessionId }, (response) => {
      console.log('🏁 Game ended');
      resolve(response?.results || []);
    });
  });
}

// Print test results
function printResults() {
  const duration = (testResults.endTime - testResults.startTime) / 1000;
  const avgLatency = testResults.answerLatencies.length > 0
    ? testResults.answerLatencies.reduce((a, b) => a + b, 0) / testResults.answerLatencies.length
    : 0;
  const avgConnectionTime = testResults.connectionTimes.length > 0
    ? testResults.connectionTimes.reduce((a, b) => a + b, 0) / testResults.connectionTimes.length
    : 0;
  const accuracy = testResults.totalAnswers > 0
    ? ((testResults.correctAnswers / testResults.totalAnswers) * 100).toFixed(1)
    : 0;

  console.log('\n' + '='.repeat(60));
  console.log('📊 LOAD TEST RESULTS');
  console.log('='.repeat(60));
  console.log(`\n⏱️  Duration: ${duration.toFixed(2)}s`);
  console.log(`\n👥 Players:`);
  console.log(`   - Configured: ${NUM_PLAYERS}`);
  console.log(`   - Joined: ${testResults.playersJoined}`);
  console.log(`   - Finished: ${testResults.playersFinished}`);
  console.log(`\n📝 Answers:`);
  console.log(`   - Total: ${testResults.totalAnswers}`);
  console.log(`   - Correct: ${testResults.correctAnswers} (${accuracy}%)`);
  console.log(`   - Total XP: ${testResults.totalXpEarned}`);
  console.log(`\n🚀 Performance:`);
  console.log(`   - Avg Connection Time: ${avgConnectionTime.toFixed(0)}ms`);
  console.log(`   - Avg Answer Latency: ${avgLatency.toFixed(0)}ms`);
  console.log(`   - Leaderboard Updates: ${testResults.leaderboardUpdates}`);
  console.log(`   - Answers/second: ${(testResults.totalAnswers / duration).toFixed(2)}`);

  if (testResults.errors.length > 0) {
    console.log(`\n❌ Errors (${testResults.errors.length}):`);
    testResults.errors.slice(0, 10).forEach(err => console.log(`   - ${err}`));
    if (testResults.errors.length > 10) {
      console.log(`   ... and ${testResults.errors.length - 10} more`);
    }
  }

  // Pass/Fail criteria
  console.log('\n' + '='.repeat(60));
  const passed = testResults.playersFinished >= NUM_PLAYERS * 0.9 &&
                 avgLatency < 1000 &&
                 testResults.errors.length < NUM_PLAYERS;

  if (passed) {
    console.log('✅ LOAD TEST PASSED');
  } else {
    console.log('❌ LOAD TEST FAILED');
    if (testResults.playersFinished < NUM_PLAYERS * 0.9) {
      console.log(`   - Not enough players finished (${testResults.playersFinished}/${NUM_PLAYERS})`);
    }
    if (avgLatency >= 1000) {
      console.log(`   - Answer latency too high (${avgLatency.toFixed(0)}ms > 1000ms)`);
    }
    if (testResults.errors.length >= NUM_PLAYERS) {
      console.log(`   - Too many errors (${testResults.errors.length})`);
    }
  }
  console.log('='.repeat(60) + '\n');

  return passed;
}

// Main test runner
async function runLoadTest() {
  console.log('╔════════════════════════════════════════════════════════════╗');
  console.log('║          WebQuest Arena - Load Test                        ║');
  console.log('╚════════════════════════════════════════════════════════════╝');
  console.log(`\n🎯 Testing with ${NUM_PLAYERS} concurrent players`);
  console.log(`🌐 Server: ${SERVER_URL}`);

  try {
    // Check server health
    console.log('\n🔍 Checking server health...');
    const healthCheck = await httpRequest('GET', `${SERVER_URL}/api/health`);
    if (healthCheck.status !== 200) {
      throw new Error('Server health check failed');
    }
    console.log('✅ Server is healthy');

    // Create host session
    const { session, hostSocket, questions } = await createHostSession();

    // Wait a moment for host to be ready
    await new Promise(r => setTimeout(r, 500));

    // Spawn players concurrently
    console.log(`\n🚀 Spawning ${NUM_PLAYERS} players...`);
    testResults.startTime = Date.now();

    const playerPromises = [];
    for (let i = 0; i < NUM_PLAYERS; i++) {
      // Stagger player joins slightly to avoid thundering herd
      await new Promise(r => setTimeout(r, 100));
      playerPromises.push(simulatePlayer(i, session.id, questions));
    }

    // Wait for all players to join
    console.log('\n⏳ Waiting for players to join...');
    await new Promise(r => setTimeout(r, 3000));

    // Start the game
    const gameStarted = await startGame(hostSocket, session.id);
    if (!gameStarted) {
      throw new Error('Failed to start game');
    }

    // Wait for all players to finish
    console.log('\n🎮 Game in progress...\n');
    const playerResults = await Promise.all(playerPromises);

    testResults.endTime = Date.now();

    // End the game
    await endGame(hostSocket, session.id);
    hostSocket.disconnect();

    // Print results
    const passed = printResults();

    process.exit(passed ? 0 : 1);

  } catch (error) {
    console.error('\n💥 Test failed with error:', error.message);
    testResults.errors.push(`Fatal: ${error.message}`);
    testResults.endTime = Date.now();
    printResults();
    process.exit(1);
  }
}

// Run the test
runLoadTest();
