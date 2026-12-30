# Conventions

Read this before your first commit in a session, or when you need a tool version.

## Platforms and toolchain

- **Target:** the server runs on the host's laptop. Students use Safari 15, Chrome 90 or newer.
  **Development:** macOS.
- **Versions:** Node 22.18 or later, because Node runs the server's `.ts` files directly. npm, with
  `package-lock.json`. The rest is in `package.json`.
- **Pinned on purpose:** Tailwind 3.4, because Tailwind 4 needs browsers from 2023. TypeScript 6.0, the
  newest that `typescript-eslint` supports.
- **CI:** none.
- **Platform traps:**
  - Node only strips types. `enum`, `namespace` and constructor parameter properties don't run, and
    imports need the real file ending (`./play.ts`, `./Button.tsx`). `npm run typecheck` catches both.
  - `better-sqlite3` is a compiled package. After changing the Node version, run `npm ci` again.
  - WebKit plays the game's sounds out loud during tests, so `playwright.config.ts` mutes every page.

## Commits

- Format: `<type>(<scope>): <imperative summary>`. Example:
  `fix(server): treat an empty HOST_PIN as unset`.
- Types in use: `feat`, `fix`, `refactor`, `test`, `docs`, `chore`. Scopes in use: `rules`, `server`,
  `client`, `host`, `e2e`, `load`, `agents`.
- The body says why, and names the rule, ADR or problem ID the change serves.
- One concern per commit.
- Branch from `main`. The maintainer merges, and nothing is pushed without being asked.

## Taste

- Decisions about the game belong in `src/shared/rules/`, never in a handler or a component.
- Comments say why. Name the rule or ADR behind a guard that looks odd.
- A known limit gets a comment: `shortcut: <the limit>, <when to upgrade>`.
- Messages say what happened and what to do, in words a student knows:
  "ERR_SESSION_STATE" → "This session has ended."
- New pages keep the retro look with the classes in `src/client/styles/theme.css` and the parts in
  `src/client/components/`.
