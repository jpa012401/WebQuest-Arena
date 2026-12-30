# WebQuest Arena rebuild: design

Status: approved by the maintainer on 2026-12-30.

Items marked **(call)** were decided by the builder, not by the maintainer. Correct any that are wrong.

## Intent

WebQuest Arena is a live quiz for teaching web development. A host opens a room, students join with
a room code, and everyone races through up to seven realms of questions. It will be used by real
students in a classroom, hosted locally.

The current version works as a prototype but is hard to change. Seven HTML pages carry their own
inline scripts (`public/player/game.html` is 4,370 lines), and game rules, database work and
messaging are mixed in `server/sockets/gameSocket.js` (1,578 lines). There are no automated tests
beyond a load script. The rebuild moves it to a framework with a clear structure, and adds an
`AGENTS.md` set based on the maintainer's guide.

## Problems this fixes

| ID | Problem today |
|---|---|
| P1 | Structure: page logic, game rules, storage and messaging are mixed, so no change is safe or testable. |
| P2 | Cheating: every correct answer is sent to every player's browser. The browser also sets hint and power-up costs and reports its own times and realm scores. |
| P3 | No access control: anyone on the network can end games, kick players, and delete sessions and questions. A player is identified only by an ID that is broadcast to the whole room, so students can act as each other. |
| P4 | Badges: 17 of 21 can never be earned. 11 have mismatched IDs (`first-blood` in code, `first_blood` in the database) and 6 are never checked. |
| P5 | Lost progress: streaks, hint use and power-up counts live only in memory. |
| P6 | Needs the internet: Tailwind and both fonts load from outside servers. |
| P7 | Broken or ignored behaviour, listed under "Behaviour that changes". |

## Goals

- Every feature in "What must still exist" works in the new version, with the same retro look.
- The server decides answers, XP, costs, timing and progress. The browser only displays and asks.
- Runs on one laptop with one command and no internet, once installed.
- Game rules are pure functions with tests.
- An agent new to the repo can work from `AGENTS.md` alone.

## Non-goals

- Student accounts, cloud hosting, several schools, translations.
- New question types, new realms, or a visual redesign.
- Moving an old `webquest.db` across. There is none in this checkout. **(call)**
- HTTPS. On plain HTTP, someone capturing Wi-Fi traffic could read the PIN. Accepted for a
  classroom. **(call)**

## Anti-goals

- A student losing progress because of a refresh, a Wi-Fi drop or a server restart.
- A correct answer reaching a browser before that student has answered.
- Losing keyboard or screen reader support.
- Folders, layers or libraries that serve no listed problem.

## Approaches

| Approach | Trade-off |
|---|---|
| **A. React + Vite, keep the Node server (chosen)** | TypeScript throughout, and the existing Express, Socket.IO and SQLite stack reorganised. Every page is rewritten, but there is still one server on one port. |
| B. Next.js | One full-stack framework, but live games need a custom socket server beside it, and its strengths (SEO, cloud hosting) don't help on a classroom laptop. |
| C. Tidy up without a framework | Least work, but nine question types stay as hand-managed HTML, and it isn't the framework that was asked for. |

The maintainer picked A because the server stack already suits a laptop. The mess is in the pages
and the mixed-up rules. A game engine was ruled out: this is mostly text, forms and ordering, and
an engine would lose the accessibility support.

The maintainer also approved four proposals: a host PIN, the server deciding everything, working
offline, and progress that survives a refresh or restart.

## Structure

One package, one `package.json`. **(call)**

| Home | Holds | May import |
|---|---|---|
| `src/shared/rules/` | Scoring, answer checking, badges, levels, hints, timing, session and player states. Pure: no clock, randomness, network or database. Time and random values are passed in. | `src/shared/` only |
| `src/shared/contracts/` | Message, API and question shapes, with validation | Zod |
| `src/server/` | `db/` (schema, queries), `game/` (applies rules and saves results), `http/`, `sockets/` | `src/shared/` |
| `src/client/` | `pages/`, `features/` (one component per question type), `components/`, `lib/` (socket, sound) | `src/shared/` |

HTTP and socket handlers only validate, call `game/`, and reply. All host actions (start, pause,
resume, end, kick) go through one path. Today each one is sent twice, by HTTP and by socket.

**Tools (call):** Vite, React, React Router, Tailwind 3.4 built locally through PostCSS, Zod, Vitest,
Playwright, `fast-check`, ESLint, with Express, Socket.IO and better-sqlite3 kept. Node 22.18 or later runs the
server's TypeScript directly, so only the client needs a build. No state library: React's own state
is enough. Zod replaces the 802-line hand-written validator. Use current versions that work together.

**Styling and student devices (call):** The pages already use Tailwind 3 (the CDN serves 3.4.17), so
staying on 3.4 lets the existing classes carry over and keeps the look. The maintainer is open to
dropping Tailwind, but that would mean restyling every page by hand for no listed problem. Tailwind 4
is ruled out because it needs browsers from about 2023. The target is Safari 15 and Chrome 90 (2021)
or later, and Vite's build target must be lowered to match, because its default is newer.

**Commands:** `npm run dev` for development. `npm run build` then `npm start` for class. `npm start`
creates and seeds the database if it is missing, then prints the address students type and the host
PIN.

**Pages:** `/` join, `/lobby`, `/play`, `/review`, `/host`, `/host/questions`, `/host/analytics`.
Old `.html` addresses are not kept. **(call)**

## What must still exist

- **Join:** room code, then nickname (up to 20 characters, unique in the room), then avatar.
  Realm preview.
- **Lobby:** live player list, realm preview, leave, "removed by host" state, start countdown.
- **Play:** all nine question types (`mcq`, `truefalse`, `code`, `spoterror` including several
  errors, `dragdrop`, `outputpredict`, `matching`, `multiblanks`, `visualmatch`), timer, hints, three
  power-ups, XP breakdown, combo display, levels and titles, badge popups, leaderboard with rank
  changes, mini quest map, pause overlay, reconnect overlay, realm-complete and quest-complete
  screens, sounds with a mute setting.
- **Review:** summary, realm and topic breakdown, question-by-question review, explanations with
  tags, tips and learning links, weak areas, retry mode for wrong answers. Learning links need
  internet, and nothing else on the page may.
- **Host dashboard:** create a session (name, realms, time limit, leaderboard on or off), room code
  with copy, start, pause, resume, end, live race map, player list with connection state, kick,
  quick stats, top players, session list, delete one, clear all.
- **Question admin:** list, filter, search, pages, add, edit, delete, import JSON (with "skip
  invalid"), export JSON and CSV.
- **Analytics:** overview, players, questions, common errors, single-player review, export JSON and
  CSV.
- **Accessibility:** the current keyboard controls, focus indicators, ARIA labels and screen reader
  announcements.

The old code is the reference for exact text, look and behaviour, except where this document differs.

## Game rules

Kept as they are today:

- **XP for a correct answer:** base XP, plus 5 if answered in under half the time limit, times the
  combo multiplier (1, 1.25, 1.5, 1.75, 2, 2.5 for streaks of 1 to 6 or more), rounded down, less the
  hint penalty, rounded down.
- **XP for a partly correct answer:** 25% of base plus up to 25% more by share correct, less the hint
  penalty. No speed or combo bonus. The streak neither grows nor resets.
- **Wrong or skipped:** no XP, and the streak resets.
- **Power-ups, once each per question:** Time Freeze 15 XP (10 seconds), 50/50 costs 20 XP (removes
  two wrong options, for `mcq`, `outputpredict` and `visualmatch`), Skip 10 XP. The server refuses a
  power-up the student can't afford, one already used on that question, and Time Freeze when there is
  no time limit.
- **Skip is one action:** it takes the XP and records the question as skipped together, so neither can
  happen without the other. Today they are two separate messages.
- **Hint penalty** comes from the question, 25% by default. Questions with no written hint get an
  automatic one, now written by the server.
- **Realm bonus:** 50 XP, once per realm. Level thresholds and titles are unchanged.
- **The time limit used for the speed bonus** is the one in force for that question. With no limit,
  it is the question's own. **(call)**
- **Answer checking** is unchanged for every type: case-insensitive, and comma-separated for answers
  with several parts.

Badge conditions follow the descriptions in `server/database/init.js`, and all 21 become earnable,
using the database's IDs. Where a description is loose: **(call)**

- Sharp Shooter needs five correct answers in a row without hints.
- Quick Draw needs the fast answer to be correct.
- First Blood is the first question of the quest, not of each realm.
- Full Stack Knight needs all seven realms in the session.

## Server authority

**Players.** Joining returns a public player ID and a secret token. The browser keeps the token in
`localStorage`, and every action is tied to the token, never to an ID in the message. Returning to
the join page offers "Continue as <nickname>" or a new player. **(call)**

Everything a student reads needs the token too, including the review, and returns only that student's
own answered questions. Today anyone can open a classmate's review by player ID and read the answers.

One tab per player is live. **(call)** Opening a second tab makes it the live one, and the older tab
shows "Open in another tab" with a "Use this tab" button. Closing the older tab doesn't mark the
student as disconnected. Choosing a new player warns that the old player can't be continued, then
replaces the token. The old token stops working on the server. A tab still on the old player shows "This player was
replaced" with only a link to the join page, and never acts as the new one. The old player's results
stay.

**Host.** A six-digit PIN is created on first run, kept in the local database and printed at start.
`HOST_PIN` overrides it. A correct PIN sets an HTTP-only cookie. After five wrong tries, a device
waits one minute. Every host page's data, every host action and all analytics need it. The public
room lookup returns only the name, status and realms. **(call)** The host's socket is checked for the
same cookie before it joins the host room or does anything.

**Questions.** The server sends one question at a time, without its correct answer, explanation or
written hint. Options for ordering, and the right-hand items for matching, are shuffled on the
server, because the question bank stores matching items in the correct order. The order stays the
same after a refresh. `spoterror` also sends how many errors to find. `visualmatch` has to send the
target styling, so a student who inspects the page can work out that one type. Accepted.

After answering, the student gets the result, the correct answer and the explanation. The next
question opens, and its clock starts, when they press Next.

**Timing.** The server records when each question opened and works out its deadline. Pausing the
session and Time Freeze move the deadline. At the deadline the browser submits whatever is entered,
even if that is nothing. The server allows two extra seconds for the network, then counts the
question as wrong. The clock keeps running while a student is disconnected, otherwise turning off
Wi-Fi would be a free pause. **(call)**

An expired question is closed when it is next touched: when the student submits or reconnects, or when
the session ends. The student then sees the "time's up" result with Next.

**Time taken** is the time a question was open, without session pauses. Time Freeze moves the deadline
but still counts as time taken, as today. Realm time and quest time are the sums of the time taken on
their questions. A question that times out counts as its full limit, plus 10 seconds if Time Freeze was
used, however late it is closed. So pauses, restarts and reading explanations never cost a speed badge. **(call)**

**Pause.** While paused, the question is covered and the server refuses answers, hints, power-ups and
Next. Anything already entered stays on the page.

**Restart.** If the server stops during a game, the session comes back paused. The host resumes it,
and any open question gets its full time again, with its time taken starting from zero. Hints and
power-ups already used on it stay used. **(call)**

**Ending a session.** The server refuses anything sent afterwards. A question still open and in time is
discarded, and doesn't count in accuracy or timing. Every student is sent to their review, including
those who reconnect later. **(call)**

**Late join.** Allowed while the session is active or paused. A student who joins during a pause sees the
pause screen, and their first question opens when the host resumes. **(call)**

## Data

Tables stay close to today's: sessions, players, questions, answers, badges, player badges. Changes:

- One answer record per player and question, created when the question opens. It holds the opening
  time, deadline, paused time, shuffled order, hint used, power-ups used, removed options, and the result. The
  database enforces one per pair. Streaks and badge counts come from saved data.
- Starting a session saves its own copy of the questions, and answers, reviews and analytics use that
  copy. Editing, deleting or re-seeding the question bank then never changes a running game or past
  results. Today, deleting or re-seeding also deletes past students' answers. **(call)**

The question bank in `server/data/questions.json` moves across unchanged: 84 questions, all nine types.

## Behaviour that changes

| Today | After |
|---|---|
| The host picks 15 to 60 seconds, but each question's own limit is used anyway. Only "No limit" works. | Choices are "Each question's own limit" (default), a fixed 15, 30, 45 or 60 seconds, or no limit. The choice is honoured. **(call)** |
| "Show leaderboard" does nothing. | When off, the server doesn't send students the leaderboard or others' XP. The host still gets both. |
| If time runs out with nothing entered, the student is stuck and can answer late. | The question counts as wrong, the student sees the result, and Next works. |
| Late join is allowed by the join page, then refused by the lobby. | Late joiners go straight into play, from the first question. |
| A kicked player never sees the "removed" screen, in the lobby or mid-game. | They see the "removed" screen and their token stops working. |
| Quest time is measured from the last realm's start, so "Speedrunner" is wrong. | The sum of the time taken on every question. |
| Export and import both drop matching items, hints, partial credit and multi-select. | Both keep every field, so an exported file can be imported again. |
| The question form can't set hints, hint penalty, partial credit or multi-select. | Add and edit cover every field. |
| The results CSV doesn't escape quotes, and neither CSV guards against text that a spreadsheet runs as a formula. | Both are handled. |
| The realm-complete button moves on a second time. It skips the first question of the next realm, or pays the last realm's bonus twice. | Each question is shown and each bonus paid once. |

## Errors

- Every socket message gets a reply, either a result or a short error code with text a student can
  read. The page shows it and stays usable.
- Repeating an action, such as a double tap or a resend after reconnecting, returns the first result
  and never scores twice.
- An answer and its XP, streak and badges are saved together or not at all.
- An unexpected crash stops the server with a clear message instead of carrying on in an unknown
  state, as it does today. Saved progress makes a restart safe.

## Testing

- **Rules (Vitest):** each scoring rule, each question type's checking (right, wrong, partial), all 21
  badges, and allowed and refused state changes.
- **Server (Vitest, real SQLite in a temporary file):** a full game over sockets, refresh and restart
  mid-game, pause and time taken, session end with a question open, two tabs, late join, kick, a student
  asking for another's review, PIN needed on every host route, and a check that no message contains a
  correct answer early, except the `visualmatch` target styling.
- **Browser (Playwright):** one full game with a host and two students, plus a keyboard-only pass over
  all nine question types.
- **Random play (Playwright and `fast-check`):** one model of the student play flow, with the short and
  full modes the guide describes.
- **Load:** the existing script is updated and must pass with 40 students, a full class. **(call)**
- **Offline:** the built app makes no requests to outside servers.

## AGENTS.md set

Based on `global_agents_guide/template`, filled in from the finished code:

- `AGENTS.md` (200 to 300 lines), `CLAUDE.md` holding only `@AGENTS.md`, `GLOSSARY.md`, and
  `docs/agents/` with every template file, including `features.md` and `scripts/check-features.sh`.
- The guide's workflow applies to work after the rebuild. The rebuild itself has no TLA+ models,
  because `/statechart` runs only when the maintainer types it. The docs say so. **(call)**
- "A note from the maintainer" is drafted from what the maintainer said here, for them to rewrite.
- `docs/guides/` with `lint-setup.md`, `evidence.md` and `pr-attachments.md`.
- Invariants: correct answers never leave the server early (the one exception
  is the `visualmatch` target styling), the server decides scoring, progress
  survives a restart, and the app works without internet.
- ESLint enforces the "May import" table and the ban on clocks and randomness in the rules.
- `.claude/settings.json` turns Superpowers off for this repo, as the template says. This goes in
  last, because it takes effect in the next session.
- The five skills are installed by the maintainer, following `skills-setup.md`. The template tells
  agents not to install them.
- The guide's "Before you commit it" checklist must pass.

## Order of work

Built on a branch. Each stage passes its tests before the next starts.

1. Project setup and shared rules, with tests.
2. Database, game service, HTTP and sockets, with tests.
3. Student pages: join, lobby, play, review.
4. Host pages: dashboard, questions, analytics.
5. Browser tests, load test and offline check.
6. Remove the old code, rewrite the README, and add the `AGENTS.md` set.

The old `public/`, `server/` and `test/` stay until stage 6. Stage 6 also removes
`afk-ralph.sh`, `ralph-ounce.sh` and `progress.txt`, which belong to the earlier Ralph Loop
experiment. They stay in git history. **(call)**

## Left to the builder

Exact table columns, message names, component breakdown, library versions, and file names inside the
folders above.
