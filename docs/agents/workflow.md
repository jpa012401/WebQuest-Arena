# Workflow detail

Read this when you change a scoring rule, add a question field or type, when the task is not a routine
ticket, or when you can't tell which row of the Workflow table in `AGENTS.md` applies.

A **Part** is one self-contained slice of a multi-part feature (for example the domain core,
then the API, then the UI). It is built and verified before the next Part starts.

## Routine ticket

Implement to the acceptance criteria. Add or update unit tests for them. Run the targeted checks
from "Verifying", and the smoke E2E if a user flow changes. Use no skills.

### Change a scoring rule

The rule and its test are in `src/shared/rules/`. The random-play model in
`tests/e2e/play.model.spec.ts` holds its own copy of the XP rules on purpose, so change that by hand
too. Then check the texts that state the number: `rg` for it in `src/client/`.

### Add a question field or type

A field touches, in this order: `src/shared/contracts/question.ts` (shape and checks),
`src/server/db/questions.json` if the original questions use it, `CSV_COLUMNS` in
`src/server/http/questionRoutes.ts`, `src/client/features/host/QuestionForm.tsx`, and
`src/shared/rules/publicQuestion.ts` **only if students may see it before answering**.

A type touches those, and also `QUESTION_TYPES` and `QUESTION_TYPE_LABELS` in
`src/shared/rules/constants.ts`, `checkAnswer.ts` and `hints.ts` beside it, a component in
`src/client/features/questions/` with its line in `QuestionView.tsx`,
`src/client/features/review/learning.ts`, and `fillAnswer` and `answerWithKeys` in `tests/e2e/`. The
type check finds most of the places you miss. A new type is a multi-part feature.

## Stateful or unclear ticket

The states live in `src/shared/rules/session.ts` (session), `src/shared/rules/timing.ts` (a question's
clock) and `src/server/game/play.ts` (a player's question).

1. Grill the acceptance criteria. The maintainer types `/grill-me`, best in a fresh conversation
   with plan mode off. If they didn't, load `grilling` yourself before you write code.
2. If the change touches state transitions, retries or races, model that slice and ask the
   maintainer to type `/statechart` (`docs/agents/statechart.md`).
3. Write the code and the unit tests for each edge case the first two steps found.
4. Run the smoke E2E for the flow.

## Multi-part feature

1. Grill the feature. The maintainer types `/grill-with-docs`. If they didn't, load `grilling` and
   `domain-modeling` yourself. Resolved terms go to `GLOSSARY.md` as they settle, and the rare
   hard decision goes to `docs/adr/`.
2. **Write the spec before the session ends.** The grilling skills keep nothing else, so every
   other decision is lost when the conversation closes. In the same conversation, run `/to-spec`
   if it is installed. Otherwise write `docs/specs/<feature>.md` by hand (gitignored, so it stays local). Then read the spec
   against the answers given: exact orderings, numeric defaults and "must never" rules are what
   gets softened.
3. Run `/statechart` on each stateful flow in the spec. Fix the spec until no rule breaks.
4. Propose the split into Parts. The maintainer approves it.
5. Build one Part at a time. Each Part has unit tests for the rules it implements, and passes
   its checks before the next Part starts.
6. On the last Part, add or update the user-action E2E model and run it with `E2E_MODE=full`.

An effort too big to settle in one session needs a map of decisions first. Matt Pocock's
`/wayfinder` does that. Ask the maintainer before you use it.

### Hit every surface

Report which of these the feature touched: rules, database, HTTP routes or socket messages, the student
pages, the host pages, UI states (loading, empty, error, offline, paused), keyboard and announcements,
unit tests, the E2E model, `docs/agents/features.md`, the glossary, `README.md`.

## The skills

| Skill | What it does | Who can start it |
|---|---|---|
| `/grill-me` | Interviews you in rounds until a plan has no unstated assumptions. Writes no files. | The maintainer, by typing it |
| `/grill-with-docs` | The same interview against the codebase, and it writes `GLOSSARY.md` and ADRs. | The maintainer, by typing it |
| `grilling`, `domain-modeling` | The two skills that the grill commands call. Both must be installed. | The commands above, or you. **Required on a large or vague task** |
| `/statechart` | Checks a TLA+ model with TLC and draws it as a Mermaid statechart. | The maintainer, by typing it |

If a grilling session asks every question at once, or never touches `GLOSSARY.md`, a dependency
did not load. Ask the agent which skills it loaded.

### Superpowers is disabled here

This project settles requirements with the grill skills, so the Superpowers plugin is disabled in
`.claude/settings.json`. Its `brainstorming` and `writing-plans` skills do the same job, and
`/grill-with-docs` is known to skip its file writes when it runs under another orchestration
layer. If Superpowers skills load anyway, tell the maintainer.

## Installed skills

The maintainer installs five skills: `grill-me`, `grill-with-docs`, `grilling`, `domain-modeling` and
`statechart`. `/to-spec` is not installed, so the spec in the multi-part steps is written by
hand. If a skill command is missing, tell the maintainer. Do not install skills yourself.
