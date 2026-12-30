# Feature map

Read this before you change an existing feature, or when you add one. It says where each feature
starts, and where its logic and tests are, so you don't have to search for them or miss one.

**Layout of this project:** by layer. A feature starts at a page in `src/client/pages/`, and its logic is
in `src/server/game/` and `src/shared/rules/`. The spec for all of them is
`docs/specs/2026-12-30-rebuild-design.md`, and none has a TLA+ model yet. Browser tests of whole flows are
in `tests/e2e/`.

## Not in the usual place

| What | Expected in | Really in |
|---|---|---|
| What makes a question valid | the rules folder | `src/shared/contracts/question.ts` |
| Who may connect, and one tab per player | the game service | `src/server/sockets/sockets.ts` |
| Checking answers in retry mode | the server | `src/client/features/review/QuestionReview.tsx` |
| Review totals, weak areas and study tips | the rules folder | `src/client/features/review` |

## Features

| Feature | Fixes | Starts at | Logic | Tests |
|---|---|---|---|---|
| Join a session, continue, or start over | P3 | `src/client/pages/JoinPage.tsx` | `src/server/game/GameService.ts` | `src/client/pages/JoinPage.test.tsx`, `tests/server/sessions.test.ts` |
| Wait in the lobby, leave, count down | P7 | `src/client/pages/LobbyPage.tsx` | `src/server/sockets/sockets.ts` | `src/client/pages/LobbyPage.test.tsx`, `tests/server/sockets.test.ts` |
| Answer the nine types of question | P1 | `src/client/features/questions/QuestionView.tsx` | `src/shared/rules/checkAnswer.ts` | `src/client/features/questions`, `src/shared/rules/checkAnswer.test.ts`, `tests/e2e/keyboard.spec.ts` |
| Play through the quest | P2, P5 | `src/client/pages/PlayPage.tsx` | `src/server/game/play.ts` | `src/client/pages/PlayPage.test.tsx`, `tests/server/play.test.ts`, `tests/e2e/play.model.spec.ts` |
| Earn XP, combos and levels | P2 | `src/client/features/play/GameHeader.tsx` | `src/shared/rules/scoring.ts`, `src/shared/rules/levels.ts` | `src/shared/rules/scoring.test.ts`, `src/shared/rules/levels.test.ts` |
| Beat the clock | P2, P7 | `src/client/features/play/Timer.tsx` | `src/shared/rules/timing.ts` | `src/shared/rules/timing.test.ts` |
| Use hints and power-ups | P2 | `src/client/features/play/QuestionCard.tsx` | `src/server/game/play.ts`, `src/shared/rules/hints.ts` | `tests/server/play.test.ts`, `src/shared/rules/hints.test.ts` |
| Earn badges | P4 | `src/client/features/play/Popups.tsx` | `src/shared/rules/badges.ts` | `src/shared/rules/badges.test.ts` |
| See the leaderboard | P7 | `src/client/features/play/Leaderboard.tsx` | `src/server/sockets/broadcast.ts` | `tests/server/sockets.test.ts` |
| Review answers and retry | P3 | `src/client/pages/ReviewPage.tsx` | `src/client/features/review` | `src/client/pages/ReviewPage.test.tsx` |
| Sign in as host | P3 | `src/client/pages/HostLoginPage.tsx` | `src/server/http/hostAuth.ts` | `tests/server/http.test.ts`, `src/client/pages/HostPages.test.tsx` |
| Create, start, pause, end and delete sessions | P1, P3 | `src/client/pages/HostPage.tsx` | `src/server/game/GameService.ts`, `src/shared/rules/session.ts` | `src/client/pages/HostPages.test.tsx`, `tests/server/sessions.test.ts` |
| Watch the class live, and kick a player | P7 | `src/client/features/host/SessionView.tsx` | `src/server/sockets/broadcast.ts` | `src/client/pages/HostPages.test.tsx`, `tests/server/sockets.test.ts` |
| Add, edit, import and export questions | P7 | `src/client/pages/QuestionsPage.tsx` | `src/server/http/questionRoutes.ts` | `src/client/pages/QuestionsPage.test.tsx`, `tests/server/http.test.ts` |
| Study and export a session's results | P7 | `src/client/pages/AnalyticsPage.tsx` | `src/server/db/analyticsRepo.ts` | `src/client/pages/AnalyticsPage.test.tsx`, `tests/server/analytics.test.ts` |

Rules:

- **One row per thing a user can do**, in the user's words. Not one row per file, page or component.
- **Point to where to start reading.** Don't list every file the feature touches.
- **In both tables, backticks mean a path from the repo root.** Write a URL route or a command name
  without them.
- **Write where the code is, not where it should be.** Open the file and confirm it runs for this
  feature before you add its path.
- **Update the row in the same change as the feature.** A wrong map is worse than no map.
- **Never leave a cell empty.** Write "none" and the reason, or "missing" if it should exist, and tell
  the maintainer.
- **Every feature fixes a listed problem.** If you can't name the problem ID, ask before you build it.
- Progress doesn't go here. It goes in `docs/agents/state.md`.

`scripts/check-features.sh` fails if a path in either table doesn't exist. It can't tell whether the
path is the right one.
