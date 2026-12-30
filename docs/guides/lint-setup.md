# The lint config

Read this before you change `eslint.config.js`. The rules for working with lints are in
`docs/agents/code-rules.md`.

## What the config covers

| Rule | What it stops | Where |
|---|---|---|
| No `any`, or unsafe use of it | Code the compiler can't check | Everywhere |
| No casts | The same, in the rules | `src/shared/rules/` |
| Every `switch` handles every case | A new state that is silently ignored | Everywhere |
| No promise left without `await` or error handling | Errors that disappear, and random ordering | Everywhere |
| No clock, random or network calls | Results that can't be repeated | `src/shared/rules/` |
| Imports follow the "May import" table in `AGENTS.md` | Layers that slowly mix | `src/` |
| No `.at()` | A crash on Chrome 90 and Safari 15 | `src/shared/`, `src/client/` |
| A suppression covers one line and gives its reason | Exceptions nobody can explain | Everywhere |
| Unused suppressions are errors | Old exceptions that no longer have a reason | Everywhere |

Test files are exempt from the browser and layer rules, and may use `!`.

Run it with `npm run lint`. It reads types, so every linted file must be covered by `tsconfig.json`.

## What it doesn't catch

- **Other functions that old browsers lack**, such as `structuredClone` or `Array.prototype.toSorted`.
  `lib` in `tsconfig.json` is ES2021, which hides most of them, but Node's types let some through.
- **CSS that old browsers lack.** Nothing checks it.
- **An import through a path alias.** There are none. If you add one, extend the import rules.

## After you change it

Break each changed rule once on purpose and see the lint fail. Then update "Non-negotiables" in
`AGENTS.md`. A row says `enforced` only when a check catches every case.
