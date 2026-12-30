# Testing

Read this before you write or change a test, an E2E model or a fixture.

## Which kind of test

| To check | Write | Example |
|---|---|---|
| A game rule | A unit test next to the rule | `src/shared/rules/scoring.test.ts` |
| Saving, refusals, pause, restart | A test on the game service with a real database file | `tests/server/play.test.ts` |
| A route, or who may call it | A real HTTP request | `tests/server/http.test.ts` |
| What another browser is told | Real sockets | `tests/server/sockets.test.ts` |
| What a page shows and sends | Testing Library in jsdom | `src/client/pages/QuestionsPage.test.tsx` |
| A flow across host and students, or a real browser | Playwright | `tests/e2e/game.spec.ts` |

- **Write the test first and see it fail for the right reason.**
- One test per rule: the allowed action, and the refused one with its exact `ErrorCode`.
- Test what a student, a host or a caller can observe. Do not assert on mocks or on wiring.
- Each `INVARIANT` in a committed model has a unit test with the same name in its title.
- A page test starts with `// @vitest-environment jsdom`. The helpers are in `src/client/testing.tsx`:
  `renderAt` shows a page at an address, `fakeApi` answers `fetch` and returns the calls made, and
  `playState` and `connection` build a player.

## Repeatable tests

- **Control the time.** `makeGame()` in `tests/server/helpers.ts` gives a `clock` you move by hand and
  random values that are the same on every run.
- **Never `sleep`.** Wait for the condition: `vi.waitFor`, or Playwright's `expect(locator)`.
- **Wait for a message on every connection you check.** When Ann's browser has been told something, Bob's
  may not have been yet. This made two socket tests fail now and then.
- **No outside network.** A local server on a free port is fine.
- **Any order, on its own.** Each test makes its own database, session and players.
- **A flaky test is a bug, in the test or in the code.** Find the cause, then run the whole suite many
  times, because some races show only under load. Don't add a retry.

## Browser tests

- `playwright.config.ts` starts the built server on port 3100 with an empty database and PIN 123456.
- A test that needs its own question bank starts a second server with `ownServer` in
  `tests/e2e/helpers.ts`, on port 3101 plus its worker number.
- Find elements the way a user does: `getByRole`, `getByLabel`, visible text. The exceptions are in the
  helpers, for things without a role of their own: the XP counter, the combo and the answer options.
- Pages start muted. A new port above 3119 needs adding to `muted` in the config.

### Random play

`tests/e2e/play.model.spec.ts` picks random actions (answer right or wrong, skip, hint, 50/50, next,
refresh, pause, resume) and compares the page with a small model after each one. An action that makes no
sense at that moment does nothing. The model works out XP itself, on purpose, so that it can't share a
mistake with the app.

| Mode | Runs | Actions per run | Use |
|---|---|---|---|
| `E2E_MODE=smoke` (default) | 8 | up to 6 | While you iterate. |
| `E2E_MODE=full` | 80 | up to 25 | Before a change to scoring, timing, pause or the play page merges. |

When a run fails:

1. Copy the seed and the list of actions from the output.
2. Write that list as a named, scripted regression test.
3. Fix the root cause. Rerun with `E2E_SEED=<seed>`, then once in full mode.

## Fixtures and test data

- **`src/server/db/questions.json`**: the real question bank. Changing it changes what classes play.
- **`question()` in `tests/server/helpers.ts`**: one valid question, with an explanation that says
  `SECRET-EXPLANATION` so a leak is easy to find.
- **`sampleReview` in `src/client/features/review/sampleReview.ts`**: one answer of each outcome.
- Never commit real student data.
- Ask before you change a fixture that more than one test file uses.
