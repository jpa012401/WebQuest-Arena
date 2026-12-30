# Repeated mistakes

Read this when the maintainer or a reviewer corrects you, or when you find a bug that could happen
again. You don't remember earlier sessions, so this log is the only way to know that a mistake has
happened before.

| Mistake | Seen | Proposed fix |
|---|---|---|
| Checked what one connection received after waiting for a different one | 2026-12-30, two tests in `tests/server/sockets.test.ts` | none yet; the rule is in `docs/agents/testing.md` |
| Treated an environment variable set to nothing as a real value (`HOST_PIN=` gave an empty PIN) | 2026-12-30, `src/server/http/hostAuth.ts`; 2026-12-30, `src/server/config.ts` | fixed with `||` and tests in `src/server/config.test.ts`; propose a lint if a new setting repeats it |
| Accepted a question whose stored answer no student can enter (repeated items, curly quotes, line breaks) | 2026-12-30, final review | tests in `src/shared/contracts/question.test.ts`; a new type or rule needs the same check |

## Logging a mistake

1. **Search the table first**, by meaning and not only by the same words. If the mistake is there,
   add the date and the commit or PR to "Seen". If it isn't, add a row.
2. **Say what was done wrong, not who did it.** One line, and general enough to match the next case:
   "Read the clock inside core logic", not "`Date.now()` on line 40 of `order.ts`".
3. **Log it in the same change as the fix.** Leave out secrets and real user data.

Don't log typos, or anything a check already catches.

## When to act

- **Seen twice: propose a fix now.** Try them in this order: a lint, a test, then a line in "The ways
  to hurt yourself" in `AGENTS.md`. A check works even when nobody remembers the rule.
- **Seen once, but expensive: don't wait for the second time.** Lost data, a leaked secret or wrong
  money needs a fix straight away.
- **The maintainer decides.** Propose the fix and write it in the table. Don't change the lint config
  or `AGENTS.md` on your own.
- **Delete the row in the same commit that adds the fix.** For a lint or a test, first put the mistake
  back, see the check fail, then undo it. A rule that is switched on may still miss this case. The
  check does the remembering from then on, and git keeps the history.
