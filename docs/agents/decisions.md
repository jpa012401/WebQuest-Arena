# Settled decisions and open questions

Read this before you propose a design change, or ask a question that may already be settled.
Decisions that are hard to reverse have a full record in `docs/adr/`. This file is the index.

"Spec" is `docs/specs/2026-12-30-rebuild-design.md`.

## Settled by the maintainer

Do not reopen these in code or in review. If you think one is wrong, say so and ask.

- **The server decides everything.** ADR 0001.
- **React and Vite, with one Node server.** Not Next.js and not a game engine. Spec, "Approaches".
- **It can be hosted online, with Dokploy behind a Cloudflare Tunnel** (2026-12-31). The classroom laptop
  still works the same, without internet. `docs/guides/deploy.md`.
- **A room holds at most 60 players** (2026-12-31), counting those who started over mid-game. The load test
  covers 40.
- **Host pages need a PIN.** Students need none. Spec, "Server authority".
- **Works offline, and progress survives a refresh or restart.** Spec, "Goals".
- **Realm 8, Architect's Keep, has its own badge.** Full Stack Knight still needs only realms 1 to 7.
- **Realm 9, Shadow Vault, covers web security and has its own badge.** Full Stack Knight does not need it either.
- **Requirements are settled with the grill skills, so Superpowers is disabled in this repo.**
  Grilling runs when called, and is required on a large or vague task. A routine ticket carries
  no ceremony.

## Settled during the rebuild, by the builder

The maintainer has seen the spec, but may still change these. Don't change them on your own.

- **The clock keeps running while a student is disconnected.** Otherwise switching off Wi-Fi is a free
  pause. Spec, "Timing".
- **A restart gives the open question its full time again.** Spec, "Restart".
- **One live tab per player.** The newest wins. Spec, "Players".
- **Badges are a list in `src/shared/rules/badges.ts`, not a table.** Two copies are how 11 of the old
  badges broke.
- **The realm screen opens on NEXT, not by itself**, so students can read the explanation first.
- **Enter doesn't work on the realm screen until you Tab to its button**, so a held key can't skip it.
- **Skip moves straight on.** The right answer is in the review.
- **After a refresh on a result, the question text is not shown.** The server sends no question then.
- **The content policy blocks scripts and outside images inside questions.** It protects students' phones
  from an imported question.
- **No migrations until a column has to change.** There is no old data yet.

## Open, for the maintainer

Do not answer these by guessing in code. If your task depends on one, stop and ask.

- How long are results kept, and who may see them? They hold students' nicknames and scores.
- Should the results of a finished session stay open to students for ever? They do now.
- **A lost reply to "join" leaves a ghost player**, and the student has to pick another nickname. Fixing it
  adds a join ID to the message in `src/shared/contracts/`. Worth it?
- **Extra text after a right answer to a code question still counts** (`flex,block` for `flex`), as in the
  first version. Should it?
- **Students are sent race data that no page shows.** Remove the message, or show them the race?

## Amending a spec

A spec changes in the commit that proves it wrong.
