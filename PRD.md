# WebQuest Arena - Gamified Web Development Assessment Platform

> **Note**: This plan will be saved as `PRD.md` in `/Users/newuser/elevatech/interns/PRD.md` upon approval.

## Project Overview

A fully local, gamified assessment platform designed to test beginners' understanding of web development fundamentals through an RPG-style quest adventure. Students race through topic "realms," earn XP and badges, while hosts monitor progress in real-time with deep analytics.

**Purpose**: Quick assessment (not a course) to analyze student understanding, with interactive corrections at the end.

---

## Core Requirements Summary

| Aspect | Choice |
|--------|--------|
| Gamification | Racing/Leaderboard + Points/Badges + Levels/Stages |
| Theme | Quest/Adventure (RPG-style map, realms, bosses, XP) |
| Question Types | Mixed (MCQ, true/false, code completion, drag-drop, spot-error) |
| Scale | 5-15 simultaneous students |
| Identity | Nickname entry (no auth) |
| Analytics | Deep (question-level, common mistakes, time tracking, exports) |
| Feedback | Interactive review (retry wrong answers) |
| Questions | Preset bank + Host customization via admin |

---

## Technology Stack

```
Backend:    Express.js + Socket.io
Database:   SQLite (better-sqlite3 for sync operations)
Frontend:   Vanilla HTML5/CSS3/JS + Tailwind CSS
Real-time:  Socket.io for live race tracking
Build:      None required (vanilla stack for simplicity)
Art Style:  Pixel Art Retro (8-bit/16-bit aesthetic)
Audio:      Sound effects with mute toggle
```

---

## Topic Realms & Question Distribution

### The Seven Realms (Assessment Stages)

| # | Realm Name | Topic | Questions | XP Value |
|---|------------|-------|-----------|----------|
| 1 | **Foundation Village** | HTML5 Basics | 8-10 | 100 XP |
| 2 | **Style Sanctuary** | CSS3 Fundamentals | 8-10 | 150 XP |
| 3 | **Box Kingdom** | Box Model & Layout | 6-8 | 150 XP |
| 4 | **Wind Temple** | Tailwind CSS | 6-8 | 150 XP |
| 5 | **Responsive Realm** | Responsiveness | 6-8 | 200 XP |
| 6 | **Script Citadel** | JavaScript + DOM | 10-12 | 250 XP |
| 7 | **Experience Peak** | UX & SEO | 6-8 | 200 XP |

**Total**: ~50-64 questions per full assessment

### Question Types Per Realm

Each realm includes a mix of:
- **Multiple Choice** (40%) - Concept understanding
- **True/False** (15%) - Quick knowledge checks
- **Code Completion** (20%) - Fill in missing code
- **Drag & Drop** (15%) - Match elements, order steps
- **Spot the Error** (10%) - Identify bugs/issues

---

## Application Architecture

```
webquest-arena/
├── server/
│   ├── index.js              # Express + Socket.io server
│   ├── database/
│   │   ├── init.js           # SQLite schema setup
│   │   ├── queries.js        # Database operations
│   │   └── webquest.db       # SQLite database file
│   ├── routes/
│   │   ├── host.js           # Host control endpoints
│   │   ├── player.js         # Player endpoints
│   │   ├── questions.js      # Question bank API
│   │   └── analytics.js      # Analytics/export endpoints
│   ├── sockets/
│   │   └── gameSocket.js     # Real-time game events
│   └── data/
│       └── questions.json    # Preset question bank
│
├── public/
│   ├── index.html            # Landing/join page
│   ├── host/
│   │   ├── dashboard.html    # Host control center
│   │   ├── analytics.html    # Deep analytics view
│   │   └── admin.html        # Question management
│   ├── player/
│   │   ├── lobby.html        # Waiting room
│   │   ├── game.html         # Main game interface
│   │   └── review.html       # Interactive review
│   ├── css/
│   │   ├── theme.css         # RPG theme styles
│   │   ├── animations.css    # Quest animations
│   │   └── components.css    # UI components
│   ├── js/
│   │   ├── socket-client.js  # Socket.io client wrapper
│   │   ├── game-engine.js    # Game state management
│   │   ├── questions.js      # Question rendering
│   │   ├── leaderboard.js    # Live leaderboard
│   │   └── host-controls.js  # Host dashboard logic
│   └── assets/
│       ├── avatars/          # Player avatar options
│       ├── badges/           # Achievement badges
│       ├── realms/           # Realm artwork/icons
│       └── sounds/           # Game sound effects
│
├── package.json
└── README.md
```

---

## Database Schema (SQLite)

```sql
-- Game Sessions
CREATE TABLE sessions (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    status TEXT DEFAULT 'waiting', -- waiting, active, paused, completed
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    started_at DATETIME,
    ended_at DATETIME,
    settings JSON -- time limits, enabled realms, etc.
);

-- Players
CREATE TABLE players (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL,
    nickname TEXT NOT NULL,
    avatar TEXT,
    current_realm INTEGER DEFAULT 1,
    current_question INTEGER DEFAULT 0,
    total_xp INTEGER DEFAULT 0,
    status TEXT DEFAULT 'waiting', -- waiting, playing, finished
    joined_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    finished_at DATETIME,
    FOREIGN KEY (session_id) REFERENCES sessions(id)
);

-- Questions Bank
CREATE TABLE questions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    realm INTEGER NOT NULL, -- 1-7
    type TEXT NOT NULL, -- mcq, truefalse, code, dragdrop, spoterror
    difficulty INTEGER DEFAULT 1, -- 1-3
    question TEXT NOT NULL,
    options JSON, -- for MCQ/dragdrop
    correct_answer TEXT NOT NULL,
    explanation TEXT,
    code_snippet TEXT, -- for code questions
    xp_value INTEGER DEFAULT 10,
    time_limit INTEGER DEFAULT 30, -- seconds
    is_preset BOOLEAN DEFAULT TRUE,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Player Answers (for analytics)
CREATE TABLE answers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id TEXT NOT NULL,
    player_id TEXT NOT NULL,
    question_id INTEGER NOT NULL,
    given_answer TEXT,
    is_correct BOOLEAN,
    time_taken INTEGER, -- seconds
    xp_earned INTEGER DEFAULT 0,
    answered_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (session_id) REFERENCES sessions(id),
    FOREIGN KEY (player_id) REFERENCES players(id),
    FOREIGN KEY (question_id) REFERENCES questions(id)
);

-- Badges/Achievements
CREATE TABLE badges (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT,
    icon TEXT,
    condition JSON -- criteria to earn
);

-- Player Badges
CREATE TABLE player_badges (
    player_id TEXT NOT NULL,
    badge_id TEXT NOT NULL,
    earned_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (player_id, badge_id)
);
```

---

## Feature Specifications

### 1. Host Dashboard

**Controls:**
- Create new session (generates 6-char room code)
- Start/Pause/Resume/End session
- View all connected players
- Kick players if needed
- Select which realms to include
- Set time limits (per question or total)

**Live Race View:**
- Visual quest map showing all players
- Real-time position updates via WebSocket
- Player avatars moving through realms
- Current realm & question for each player

**Analytics Panel:**
- Per-student scores and XP
- Time taken per question
- Topic-wise performance breakdown
- Common wrong answers highlighted
- Export to CSV/JSON

### 2. Player Experience

**Join Flow:**
1. Enter room code (or auto-join if single session)
2. Enter nickname
3. Select avatar (8-12 options)
4. Enter lobby (see other players, wait for host)

**Game Interface:**
- Quest map showing progress through realms
- Current realm theme & artwork
- Question display with type-specific UI
- Timer (if enabled)
- XP counter & level progress bar
- Mini leaderboard (top 5)
- Streak bonus indicator

**Question UIs by Type:**
- **MCQ**: 4 clickable options with hover effects
- **True/False**: Two large buttons
- **Code Completion**: Monaco-style editor with syntax highlighting
- **Drag & Drop**: Draggable elements to target zones
- **Spot Error**: Code block with clickable line numbers

### 3. Gamification Elements

**XP & Leveling:**
- Base XP per correct answer (10-25 based on difficulty)
- Speed bonus (+5 XP for fast answers)
- Streak bonus (consecutive correct: x1.5, x2, x2.5)
- Realm completion bonus (+50 XP)

**Badges (Examples):**
| Badge | Condition |
|-------|-----------|
| First Blood | Answer first question correctly |
| Speed Demon | Complete any realm under 2 minutes |
| Perfectionist | Get 100% on any realm |
| HTML Hero | Master Foundation Village |
| CSS Sorcerer | Master Style Sanctuary |
| JS Warrior | Master Script Citadel |
| Full Stack Knight | Complete all realms with 80%+ |
| Speedrunner | Finish entire quest under 15 minutes |

**Leaderboard:**
- Real-time ranking by XP
- Shows current realm progress
- Animated position changes
- Top 3 highlighted with medals

### 5. Visual & Audio Design (Pixel Art Retro)

**Visual Style:**
- 8-bit/16-bit pixel art aesthetic throughout
- Chunky pixel fonts (e.g., Press Start 2P, VT323)
- Pixel art avatars (8-12 character options)
- Retro game-style realm maps and backgrounds
- Pixel badge icons and achievement graphics
- CRT scanline effects (optional toggle)
- Retro color palette (limited, vibrant colors)

**UI Elements:**
- Pixelated buttons with hover glow effects
- 8-bit style progress bars and XP meters
- Retro dialog boxes with typewriter text
- Pixel art icons for question types
- Animated pixel sprites for correct/wrong feedback

**Sound Effects (with mute toggle):**
| Event | Sound |
|-------|-------|
| Correct answer | 8-bit "coin collect" chime |
| Wrong answer | Retro "buzz" or "bonk" |
| Level up | Classic RPG level-up fanfare |
| Badge earned | Achievement unlock jingle |
| Realm complete | Victory tune |
| Game start | Quest begin horn |
| Streak bonus | Combo multiplier sound |
| Timer warning | Urgent beeping (last 10s) |

**Asset Sources (Free/Open):**
- Google Fonts: Press Start 2P, VT323
- OpenGameArt.org for CC0 pixel art
- Freesound.org for 8-bit sound effects
- Custom CSS pixel art for simple elements

### 4. Interactive Review (Post-Game)

**Features:**
- Navigate all questions attempted
- See your answer vs correct answer
- Read detailed explanation
- **Retry Mode**: Attempt wrong questions again
- Topic summary with weak areas highlighted
- Recommendations for improvement

---

## Socket.io Events

### Host Events
```javascript
// Emits
'session:create'     -> { sessionId, settings }
'session:start'      -> { sessionId }
'session:pause'      -> { sessionId }
'session:resume'     -> { sessionId }
'session:end'        -> { sessionId }
'player:kick'        -> { playerId }

// Listens
'player:joined'      <- { playerId, nickname, avatar }
'player:progress'    <- { playerId, realm, question, xp }
'player:finished'    <- { playerId, finalScore }
```

### Player Events
```javascript
// Emits
'player:join'        -> { sessionId, nickname, avatar }
'player:answer'      -> { questionId, answer, timeTaken }
'player:realm:complete' -> { realm, score }

// Listens
'game:start'         <- { questions, settings }
'game:pause'         <- {}
'game:resume'        <- {}
'game:end'           <- { results }
'leaderboard:update' <- { rankings }
'player:xp'          <- { xp, streak, badge? }
```

---

## API Endpoints

### Host Routes (`/api/host`)
```
POST   /session          - Create new session
GET    /session/:id      - Get session details
PUT    /session/:id      - Update session (start/pause/end)
GET    /session/:id/players - Get all players
DELETE /session/:id/player/:pid - Kick player
```

### Player Routes (`/api/player`)
```
POST   /join             - Join session
GET    /progress/:id     - Get player progress
POST   /answer           - Submit answer
GET    /review/:id       - Get review data
```

### Questions Routes (`/api/questions`)
```
GET    /                 - Get all questions (admin)
GET    /realm/:id        - Get questions for realm
POST   /                 - Add question (admin)
PUT    /:id              - Edit question (admin)
DELETE /:id              - Delete question (admin)
POST   /import           - Bulk import questions
```

### Analytics Routes (`/api/analytics`)
```
GET    /session/:id           - Session analytics
GET    /session/:id/export    - Export CSV/JSON
GET    /session/:id/common-errors - Most missed questions
GET    /player/:id            - Individual player analytics
```

---

## Sample Question Bank Structure

```json
{
  "realm": 1,
  "type": "mcq",
  "difficulty": 1,
  "question": "Which HTML5 tag is used to define navigation links?",
  "options": ["<navigate>", "<nav>", "<navigation>", "<links>"],
  "correct_answer": "<nav>",
  "explanation": "The <nav> element defines a set of navigation links. It's a semantic HTML5 element that helps screen readers and search engines understand the page structure.",
  "xp_value": 10,
  "time_limit": 20
}
```

```json
{
  "realm": 6,
  "type": "code",
  "difficulty": 2,
  "question": "Complete the code to select all elements with class 'item' and add a click event listener:",
  "code_snippet": "const items = document.______('item');\nitems.forEach(item => {\n  item.addEventListener('______', handleClick);\n});",
  "correct_answer": "querySelectorAll('.item'), click",
  "explanation": "querySelectorAll returns all matching elements as a NodeList. The first argument to addEventListener is the event type as a string.",
  "xp_value": 20,
  "time_limit": 45
}
```

---

## Implementation Phases

### Phase 0: Project Setup
1. ~~Save this document as `PRD.md` in project root~~ DONE
2. ~~Initialize npm project with `package.json`~~ DONE
3. ~~Set up project folder structure~~ DONE
4. ~~Install all dependencies~~ DONE

### Phase 1: Core Backend Setup
1. ~~Initialize Express.js project with dependencies~~ DONE
2. ~~Set up SQLite database with schema~~ DONE
3. ~~Create database initialization and seed scripts~~ DONE
4. ~~Implement basic CRUD routes for sessions/players/questions~~ DONE
5. ~~Set up Socket.io server~~ DONE

### Phase 2: Question Bank
1. ~~Design 50-64 preset questions across all 7 realms~~ DONE
2. ~~Create question import/export functionality~~ DONE
3. ~~Build admin interface for question management~~ DONE
4. ~~Add validation for question formats~~ DONE

### Phase 3: Host Dashboard
1. ~~Build session creation and management UI~~ DONE
2. ~~Implement live race visualization (quest map)~~ DONE
3. ~~Create real-time player tracking display~~ DONE
4. ~~Add start/pause/end controls~~ DONE
5. ~~Build basic analytics display~~ DONE

### Phase 4: Player Game Interface
1. ~~Create join/lobby flow~~ DONE
2. ~~Build main game UI with RPG theme~~ DONE
3. ~~Implement all 5 question type renderers~~ DONE
4. ~~Add XP/streak/level animations~~ DONE
5. ~~Build live mini-leaderboard~~ DONE

### Phase 5: Real-time Integration
1. ~~Connect Socket.io for all live events~~ DONE
2. ~~Implement race position synchronization~~ DONE
3. ~~Add leaderboard real-time updates~~ DONE
4. ~~Handle disconnection/reconnection~~ DONE

### Phase 6: Interactive Review
1. ~~Build post-game review interface~~ DONE
2. ~~Implement retry functionality~~ DONE
3. ~~Add detailed explanations display~~ DONE
4. ~~Create topic-wise breakdown~~ DONE

### Phase 7: Deep Analytics
1. ~~Build comprehensive analytics dashboard~~ DONE
2. ~~Add question-level analysis~~ DONE
3. ~~Implement common error highlighting~~ DONE
4. ~~Create CSV/JSON export functionality~~ DONE

### Phase 8: Polish & Testing
1. ~~Add RPG theme assets (avatars, badges, realm art)~~ DONE
2. ~~Implement sound effects (optional toggle)~~ DONE
3. ~~Test with 5-15 concurrent users~~ DONE
4. ~~Performance optimization~~ DONE
5. ~~Final bug fixes~~ DONE

---

## Files to Create

### Backend (server/)
- `index.js` - Main server entry point
- `database/init.js` - Database setup
- `database/queries.js` - SQL query helpers
- `routes/host.js` - Host API routes
- `routes/player.js` - Player API routes
- `routes/questions.js` - Question management
- `routes/analytics.js` - Analytics endpoints
- `sockets/gameSocket.js` - Socket event handlers
- `data/questions.json` - Preset question bank

### Frontend (public/)
- `index.html` - Landing page
- `host/dashboard.html` - Host control center
- `host/analytics.html` - Analytics view
- `host/admin.html` - Question admin
- `player/lobby.html` - Player waiting room
- `player/game.html` - Main game
- `player/review.html` - Post-game review
- `css/theme.css` - RPG theme styles
- `css/animations.css` - Animations
- `js/socket-client.js` - Socket wrapper
- `js/game-engine.js` - Game logic
- `js/questions.js` - Question renderers
- `js/leaderboard.js` - Leaderboard component
- `js/host-controls.js` - Host dashboard logic

---

## Verification Plan

### Manual Testing
1. Start server, verify database creates
2. Host: Create session, verify room code
3. Open 3-5 player tabs, join session
4. Host: Start game, verify all players receive questions
5. Answer questions, verify XP/leaderboard updates
6. Complete all realms, verify review page works
7. Host: Check analytics, export data
8. Test pause/resume functionality
9. Test player disconnection/reconnection

### Load Testing
1. Simulate 15 concurrent WebSocket connections
2. Verify real-time updates don't lag
3. Check database performance with rapid writes

---

## Dependencies

```json
{
  "dependencies": {
    "express": "^4.18.x",
    "socket.io": "^4.6.x",
    "better-sqlite3": "^9.x",
    "uuid": "^9.x",
    "cors": "^2.8.x"
  },
  "devDependencies": {
    "nodemon": "^3.x"
  }
}
```

---

## Running the Application

```bash
# Install dependencies
npm install

# Initialize database with preset questions
npm run db:init

# Start development server
npm run dev

# Access points:
# - Host Dashboard: http://localhost:3000/host/dashboard.html
# - Player Join: http://localhost:3000/
```
