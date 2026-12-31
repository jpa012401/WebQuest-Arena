# WebQuest Arena

WebQuest Arena is a live web-development quiz played as a retro quest. A teacher (the **host**)
opens a room, students join with a six-character code from their own phones and laptops, and everyone
plays through up to eight **realms** of questions at their own pace.

It runs on one classroom laptop (macOS, Windows or Linux with Node 22.18 or later), over the local
Wi-Fi and without internet. It can also be hosted online with Dokploy. A mistake here shows up in front of a class: lost progress, a leaked
answer or a wrong score can't be taken back mid-lesson.

The project exists to fix **P1–P7** ("Problems this fixes" in
`docs/specs/2026-12-30-rebuild-design.md`). Every architectural choice traces to one of them.

## How to use this file

- This file is loaded in every session, so it holds only **standards, triggers and pointers**.
  The detail lives in the files listed under "Read as needed".
- **Open a linked file only when your task matches its trigger.** Do not read them all "for
  context". Each one costs tokens that the task then can't use.
- **Run only the checks your change requires** (see "Verifying").
- An explicit instruction from the maintainer overrides anything here except the
  **Non-negotiables**. If a rule conflicts with your task, say so and ask.
- Keep this file under 300 lines. New detail goes in a linked file, and this file gets one line
  that points to it.

## Read as needed

| Open this | When |
|---|---|
| `GLOSSARY.md` | Before you name anything (identifier, UI text, commit scope), or when a domain word is unclear. |
| `docs/agents/workflow.md` | You change a scoring rule, or add a question field or type. Also when the task is not a routine ticket, or you can't tell which row of "Workflow" applies. |
| `docs/agents/statechart.md` | Before you write or run a TLA+ model. |
| `docs/agents/testing.md` | Before you write or change a test, an E2E model or a fixture. |
| `docs/agents/code-rules.md` | Before you add or change a type or a state, or write code that needs the time, a random value, a new ID or the network. Also when a lint fails. |
| `docs/agents/features.md` | Before you change an existing feature, or when you add one. |
| `docs/agents/decisions.md` | Before you propose a design change, or ask a question that may already be settled. |
| `docs/agents/mistakes.md` | When the maintainer or a reviewer corrects you, or you find a bug that could happen again. |
| `docs/agents/state.md` | At the start of feature work: what works, what is next, what has never run for real. |
| `docs/agents/conventions.md` | Before your first commit in a session, or when you need a tool version. |
| `docs/guides/lint-setup.md` | Before you change the lint config. |
| `docs/guides/evidence.md` | The maintainer asks for evidence. |
| `docs/guides/pr-attachments.md` | Before you add images or video to a PR. |
| `docs/guides/deploy.md` | Before you change the Docker files, `PUBLIC_URL`, or anything about hosting online. |
| `docs/adr/` | Before you change something that looks odd on purpose. |

Area documents. All three are sections of `docs/specs/2026-12-30-rebuild-design.md`. Read the
section for the area you change, and no other.

| Area | Section | Start reading the code at |
|---|---|---|
| Scoring, badges, hints, power-ups | "Game rules" | `src/shared/rules/` |
| Timing, pause, restart, tokens, PIN | "Server authority" | `src/server/game/play.ts`, `src/server/sockets/sockets.ts` |
| What is saved | "Data" | `src/server/db/schema.sql` |

`docs/specs/` and `docs/plans/` are gitignored: they exist only on the maintainer's computer. If a spec you
need is missing, ask for it. Don't guess, and never commit one.

**Sources of truth, in rank order:** code and `schema.sql` → `specs/tla/` models that pass (none
yet) → `GLOSSARY.md` and ADRs → other docs. Where code and a document disagree, the code wins. Fix
the document in the same change, unless the code breaks an invariant below. Then ask.

## Four things this project can't trade away

### 1. No correct answer reaches a browser before that student has answered

The first version sent every correct answer to every phone, so anyone who opened the browser tools
could read them all. **`toPublicQuestion` in `src/shared/rules/publicQuestion.ts` is the only way a
question goes out, and it names each field it sends.** The one exception is `visualmatch`, which has to
send the target styling to draw it (`target_css`).

### 2. The server decides scoring, costs, time and progress

The first version trusted times and costs that the browser reported. **The browser sends what the
student entered, and never a score, a cost, a time or a player ID.** Who is asking comes from the secret
token, or from the host's cookie. See `docs/adr/0001-server-decides-everything.md`.

### 3. Progress survives a refresh, a Wi-Fi drop and a restart

Students' phones lock and Wi-Fi drops in every lesson. **Every change to a player is saved before the
reply is sent, in one transaction, and repeating a request returns the first result and never scores
twice.** Nothing that matters lives only in memory.

### 4. The app works without internet

Classroom internet fails. The first version loaded its styles and fonts from outside and broke.
**Every font, style and script ships in the build.** The learning links in the review are the one
exception: they are ordinary links that only matter when clicked.

## A note from the maintainer

> Draft, written by an agent from what I said during the rebuild. To be rewritten in my own words.

This is for real students in a real classroom, run from my own laptop. I would rather have something
small that never falls over in front of a class than something clever. Keep it in a clear structure, so
the next change is easy to make in the right place.

Keep the retro look. It is a game first, and the students notice. Don't add accounts or
anything else that needs looking after.

## The ways to hurt yourself

1. **Reading the clock with `Date.now()` in the browser to decide a deadline.** Phone clocks are wrong
   by minutes. Use the server's `deadline` with the `clockOffset` the player socket works out.
2. **Using a feature that old phones lack.** Students bring Safari 15 and Chrome 90. Vite rewrites
   syntax but adds no missing functions, and CSS such as `color-mix` fails silently. Lint only catches
   `.at()`.
3. **Forgetting that the page can't rebuild itself.** `npm start` and the E2E tests serve `dist/client`.
   After a client change, run `npm run build` first, or you are testing the old page.
4. **Editing a question and expecting a running game to change.** Starting a session copies its
   questions. That is on purpose: results must not change afterwards.
5. **Adding a field to `Question` in one place.** It also has to survive import, export and the form,
   and it must stay out of `PublicQuestion` if it helps to answer. Follow "Add a question field or type"
   in `docs/agents/workflow.md`.
6. **Splitting a feature before its rules are settled.** Part 1 built on a guess gets rewritten in
   Part 3. Settle the rules first (`docs/agents/workflow.md`).
7. **Losing decisions between sessions.** A grilling session keeps only glossary terms and the few ADRs.
   Write everything else to a spec before the session ends.
8. **Weakening a rule to make a check pass.** Disabling a lint, adding a cast, raising a timeout and
   rerunning a flaky test all hide the bug. Change the design, or ask.

## Workflow

Pick the first row that matches. **When unsure which row applies, ask.**

| Work type | Trigger | Gates |
|---|---|---|
| **Routine ticket** | Clear acceptance criteria. No state transition changes. | Implement to the criteria. Unit tests for the criteria. Targeted checks. Smoke E2E if a user flow changes. No skills. |
| **Stateful or unclear ticket** | The task is vague (unclear criteria), or it touches session, player or question states, timing, retries or races. | `/grill-me` on the criteria → `/statechart` on the slice if transitions change → code and unit tests → smoke E2E. |
| **Multi-part feature** | The task is large: it has to be built in sequential parts. | `/grill-with-docs` → write the spec → `/statechart` on stateful flows → maintainer approves the split → one part at a time with tests → full E2E on the last part. |

The steps for each row and the skills they need are in `docs/agents/workflow.md`.

### Skill rules

- **A large or vague task must be grilled before any code, even if the maintainer didn't call
  it.** Code built on a guess gets rewritten. You can't start `/grill-me` or `/grill-with-docs`
  yourself, so load the skills behind them: `grilling` for a vague ticket, `grilling` and
  `domain-modeling` for a multi-part feature.
- `/statechart` runs only when typed. When a gate calls for it, ask the maintainer to type it.
- Never use these skills on a routine ticket unless the maintainer calls them.
- Requirements are settled with the grill skills, so Superpowers is disabled in this repo. If its
  skills still load, say so and don't use them.
- If a skill's instructions conflict with this file, this file wins.

### Working rules

- **Ask before** you change `schema.sql`, change a message or route in `src/shared/contracts/`, change
  `tests/server/helpers.ts` or `tests/e2e/helpers.ts`, add a dependency, or run anything destructive or
  outward-facing.
- **There are no migrations.** `schema.sql` only creates what is missing, so a changed column breaks
  every existing `data/webquest.db`. Settle how old files are handled before you change one.
- **`data/` holds the maintainer's real classes.** Never open, reset or delete it. For your own runs set
  `DB_PATH` to a temporary file and `PORT` to a free port.
- Scratch work goes in `.scratch/` (gitignored). Nothing there is a source of truth.

## Verifying

Run the checks for what you changed, and nothing more.

| You changed | Run |
|---|---|
| `src/shared/` | `npx vitest run src/shared` |
| `src/server/` or `src/shared/contracts/` | `npx vitest run tests/server src/server` |
| `src/client/` | `npx vitest run src/client`, then look at the page in a browser |
| A user flow, while you iterate | `npm run test:e2e -- <name>`, for example `-- game` |
| Scoring, timing, pause or the play page, before merge | `npm run build && E2E_MODE=full npx playwright test play.model` |
| Sockets, broadcasts or database queries | `HOST_PIN=<pin> npm run test:load` against a running server |
| A font, style, script or anything loaded by a page | `npm run test:e2e -- offline` |
| Any code | `npm run typecheck && npm run lint` |
| `docs/agents/features.md`, or you added, moved or deleted a feature's files | `scripts/check-features.sh` |

What each one proves:

- `npm test` runs the pages in a simulated browser. It proves behaviour, not looks: layout, fonts and
  old-browser support need a real one.
- The E2E tests use current Chromium and WebKit, not Safari 15 or Chrome 90.
- The load test runs on one machine, so it says nothing about classroom Wi-Fi.

### Do not run these unless the maintainer asks

- **`E2E_MODE=full npm run test:e2e` with no name**: it adds minutes and only `play.model` changes.
- **`npm run db:seed` without `DB_PATH`**: it undoes the maintainer's edits to the original questions.
- **`npm start` or `npm run dev` without `DB_PATH`**: it uses the maintainer's real data, and pauses a
  game that was running.

### What counts as verified

- A test covers the refused action as well as the allowed one, and checks something a student, a host or
  a caller can observe.
- A new test was seen to fail before the code made it pass.
- A random-play failure is fixed only when its sequence is a named regression test.
- Say plainly what you could not run, and why.

Detail: `docs/agents/testing.md`.

## Non-negotiables

| Rule | Check | State |
|---|---|---|
| No answer is sent before the student has answered | `npm test` (`no answer is sent before…`, `no question gives away…`) | enforced |
| Every host route and host message needs the PIN | `npm test` lists the routes | enforced for listed routes; add new ones to `HOST_ROUTES` |
| No page needs the internet | `npm run test:e2e -- offline`, and the server's content policy | enforced |
| No casts in `src/shared/rules/`, no unsafe `any` anywhere | `npm run lint` | enforced |
| `src/shared/rules/` never reads the clock, random values or the network itself | `npm run lint` | enforced |
| Imports follow the "May import" table | `npm run lint` | enforced |
| Zero lint warnings | `npm run lint` | enforced |
| Every lint suppression covers one line and gives its reason | `npm run lint` | enforced |
| Works on Safari 15 and Chrome 90 | `npm run lint` catches `.at()` only | honour-system |
| Everything works from the keyboard and is announced to screen readers | `npm run test:e2e -- keyboard` covers answering questions only | honour-system |
| A flaky test is fixed, never skipped or rerun until it passes | review | honour-system |
| Never commit student data, a PIN or a database | `.gitignore` covers `data/` | honour-system |
| A multi-part feature has a written spec before Part 1 code | review | honour-system |

Argue with these by changing the check, not by working around it.

## Architecture

One Node process serves the built pages, the HTTP API and the sockets, and keeps everything in one SQLite
file. Joining, the host's lists, questions and analytics go over HTTP. Playing and the live views go over
Socket.IO. Both only check the message, call the game service, and reply. The game service loads what is
saved, applies the pure rules, and saves the result in one transaction.

| Home | Holds | May import |
|---|---|---|
| `src/shared/rules/` | Scoring, checking, badges, levels, hints, timing, session states | `src/shared/` only |
| `src/shared/contracts/` | Message, API and question shapes, with validation | `src/shared/`, Zod |
| `src/server/` | `db/`, `game/`, `http/`, `sockets/` | `src/shared/`, packages |
| `src/client/` | `pages/`, `features/`, `components/`, `lib/` | `src/shared/`, packages |

- **Time and randomness are passed in** (`Deps` in `src/server/game/play.ts`), so a test can replay any
  moment of a game.
- **Host pages load separately** (`lazy` in `src/client/App.tsx`), so students' phones never download
  them. Don't import Zod from a student page: it is most of that saving.
- **No state library.** The server's `PlayState` is the state, and the page draws it.

## Where code lives

```text
├── AGENTS.md            # this file; CLAUDE.md is one line that imports it
├── GLOSSARY.md          # domain words only
├── .claude/settings.json  # disables Superpowers for this repo
├── docs/                # agents/ and guides/ (read as needed), adr/; specs/ and plans/ are gitignored
├── scripts/             # repo checks
├── src/shared/          # rules/ and contracts/, used by both sides
├── src/server/          # index.ts starts it; db/questions.json is the original question bank
├── src/client/          # pages/ are the routes in App.tsx; features/ hold the parts of a page
├── tests/server/        # HTTP, socket and game tests against a real database file
├── tests/e2e/           # Playwright, with play.model.spec.ts as the random-play model
├── tests/load/          # a class of 40
├── data/                # gitignored: the real database
└── .scratch/            # gitignored
```

- Unit tests sit next to their file: `scoring.ts` and `scoring.test.ts`.
- **Search the whole repo before you write something new**, or you'll build it twice.
- **New code goes where this tree says.** If no place fits, ask.

## Dev commands

```bash
npm ci                           # install dependencies
npm run dev                      # pages on :5173 with reload, server on :3000 (set DB_PATH)
npm run build && npm start       # what a class uses (set DB_PATH)
npm test                         # all unit, page and server tests
npm run test:e2e -- game         # build, then one E2E file in Chromium and WebKit
npm run typecheck && npm run lint
```

## Commits

`<type>(<scope>): <imperative summary>`. One concern per commit: if the message says "also",
split it. Never commit `.scratch/`, `data/`, secrets or student data. The rest is in
`docs/agents/conventions.md`.
