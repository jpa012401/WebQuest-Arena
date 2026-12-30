# Code rules

Read this before you add or change a type or a state, before you write code that needs the time,
a random value, a new ID or the network, and when a lint fails.

## Types

**Make wrong states impossible to write.** A state that can't be written needs no check and no
test, and nobody can forget to handle it.

- **One type per state** when states carry different data. `Validation` in
  `src/shared/contracts/question.ts` has either a question or errors, never both.
- **Handle every case.** Lint fails a `switch` that misses one, so leave out `default`. For a table over
  a fixed set, use `Record<Status, V>`: a new status then breaks the build until it has a value.
- **Use `Partial<Record<…>>` or a `Map` when a key may be missing.** The compiler does not warn about a
  missing key or array index here (`noUncheckedIndexedAccess` is off), so check it yourself.
- **Check outside data once, where it enters.** Socket messages, HTTP bodies, imports and saved browser
  data are parsed with Zod or a check function. Code after that trusts the type.
- **No casts in `src/shared/rules/`.** Elsewhere, a cast is allowed only where data enters: a parsed
  JSON column that this server wrote, or a reply whose shape `src/shared/contracts/` promises.
- **Question fields stay in snake_case.** They match the import and export files teachers already have.

## Refusals and errors

- **A rule returns the refusal as a value**, such as `nextStatus` returning `null`. It never throws.
- **The game service throws a `GameError`** with an `ErrorCode` and a sentence for the student. HTTP and
  sockets both turn it into the same reply.
- **Anything else that is thrown is a bug.** It is logged, and the student sees only "Something went
  wrong on the server."
- In the client, `api` and `ask` throw a `Failure`. Show it with `messageOf(failure)`.

## Determinism

**The same input gives the same result, every time.** Otherwise a failure can't be replayed.

- **Rules never read the outside world.** `now` and `random` come in as arguments. The server gets them
  from `Deps`, which only `src/server/index.ts` fills with the real ones. New IDs, tokens and room codes
  are made in `src/server/game/GameService.ts`.
- **Times are whole milliseconds since 1970**, in the database and in messages. The limits a
  person sets are in seconds: a question's `time_limit` and a session's `timeLimit`.
- **State the order.** Every query whose order matters has an `ORDER BY`.
- **A repeated request is safe.** A second submit of the same question returns the saved result. Phones
  resend after a dropped connection, so a new action needs the same care.
- **Load, decide and save inside one `db.transaction`.** Send broadcasts after it.

## React

- The server's `PlayState` is the truth. Don't keep a copy of XP, streak or progress in a component.
- Popups and sounds come from the reply to something the student just did, never from a change in state, or
  a refresh would play them again.
- Anything that opens over the page uses `Modal` or `Overlay`, which hold and return the keyboard focus.

## Lints

**A lint is a rule that nobody has to remember.** When `docs/agents/mistakes.md` shows the same
mistake twice, propose a lint for it before you add a sentence to a document.

- **Zero warnings.** A warning that is allowed to stay hides the next one.
- **Fix the code, not the lint.** Don't turn a rule off, loosen the config or cast to get past an
  error. If the rule is wrong, say so and ask.
- **Suppress a lint only when the maintainer agrees.** The suppression covers one line and gives its
  reason.
- **Don't mix lint clean-up with other work.** It goes in its own commit.

What the config covers is in `docs/guides/lint-setup.md`.
