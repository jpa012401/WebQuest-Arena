# Statechart

Read this before you write or run a TLA+ model. The skill's own `SKILL.md` is the reference for
how to write the spec and the view. This file holds what is specific to this project, and the
traps.

**No models exist in this repo yet.** The first one creates `specs/tla/` and `docs/diagrams/`. Good first
subjects: a question's clock (`src/shared/rules/timing.ts`) and one player's question flow
(`src/server/game/play.ts`), where pause, restart, timeout and a repeated answer meet.

## What it needs

- A runtime that runs TypeScript: Node 22.18 or later in 22.x, or Node 23.6 or later.
- `mise`, and network access on the first run. The first run installs TLC and Java through mise.
- Three files: `<Model>.tla`, `<Model>.cfg`, and a **view module**. The view is a JavaScript or
  TypeScript file passed with `--view`. It is not a TLA+ file. It exports `state(vars)`, and
  optionally `step(action, from, to)`, `group(vars)`, `colors` and `title`.

```sh
<skill dir>/scripts/statechart <Model>.tla --config <Model>.cfg --view <Model>.view.ts --out <dir>
```

## Where the files go

- Explore in `.scratch/statechart/<slice>/`. The skill says to work outside the repo. This
  project uses a gitignored folder inside it instead, so the files survive the session.
- A model that will be kept in step with the code moves to `specs/tla/`, with its config and
  view.
- A chart from a model that passes goes to `docs/diagrams/<flow>.mmd`.

## Writing the model

- Each rule the maintainer agreed to is an `INVARIANT`. **Never weaken a rule to make it hold.**
  If the model has no variable for a rule, add the variable.
- Write `Next` as a disjunction of named actions. If you don't, TLC names every step `Next`.
- A correct end state still counts as a deadlock. Add an action that is true only in end states
  and changes nothing, such as `Done == phase \in {"paid", "failed"} /\ UNCHANGED vars`.
- Keep the constants small, or add a `CONSTRAINT`. TLC goes past a state that breaks a rule, so
  an unbounded model can run without end.
- Labels are in the reader's words ("Paying", "you press cancel"). Keep variable and action
  names out of them.
- Aim for about 20 arrows. Above 500 states the chart draws only the paths to broken rules.

## What counts as verified

All four must hold:

1. No state is marked `breaks` or `mayBreak`.
2. The report lists nothing under **"Rules not checked"**. After the first break, each run stops
   at 100,000 states, and a rule it didn't reach may hold or break.
3. Each guard in the model points to a real check in the code, by `file:line`.
4. Each bug path was replayed against the real code, as a test or a live repro, one step per
   action. If the bug does not occur in the code, assume the model is wrong until you show it
   isn't.

The model checker checks the model. It does not check the code. Always pair it with unit tests
for the same rules.

## Handing off

Give the maintainer the chart as a `mermaid` block, and:

- one line per bug: the rule, the rule in plain words, and the path as the report numbers it;
- which steps the chart hides;
- what the model leaves out;
- the command that makes the files again.
