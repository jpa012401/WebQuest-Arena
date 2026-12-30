import { expect, test, type Page } from '@playwright/test';
import * as fc from 'fast-check';
import type { Question } from '../../src/shared/contracts/question.ts';
import { ALL_REALMS } from '../../src/shared/rules/constants.ts';
import { fillAnswer, join, next, ownServer, shownQuestion, submit, xp } from './helpers.ts';

const FULL = process.env.E2E_MODE === 'full';
const [RUNS, MAX_ACTIONS] = FULL ? [80, 25] : [8, 6];
// A failure prints its seed. Set E2E_SEED to it to replay the run.
const SEED = process.env.E2E_SEED ? Number(process.env.E2E_SEED) : Date.now() % 2 ** 31;

const ACTIONS = ['right', 'wrong', 'skip', 'hint', 'fifty', 'next', 'refresh', 'pause', 'resume'] as const;
type Action = (typeof ACTIONS)[number];

// Written out again on purpose: the model must not share a mistake with the app.
const COMBO = [1, 1, 1.25, 1.5, 1.75, 2, 2.5];
const SPEED_BONUS = 5;
const REALM_BONUS = 50;
const COST = { skip: 10, fifty: 20 };

class Model {
  at = 0;
  screen: 'question' | 'result' | 'realm' = 'question';
  paused = false;
  xp = 0;
  streak = 0;
  hinted = false;
  halved = false;
  readonly bank: Question[];

  constructor(bank: Question[]) {
    this.bank = bank;
  }
  get question() {
    return this.bank[this.at];
  }
  get endsRealm() {
    return this.bank[this.at + 1]?.realm !== this.question.realm;
  }
  finish(gained: number, streak: number) {
    this.xp += gained + (this.endsRealm ? REALM_BONUS : 0);
    this.streak = streak;
    this.screen = 'result';
  }
  right() {
    const streak = this.streak + 1;
    const gained = Math.floor((this.question.xp_value + SPEED_BONUS) * COMBO[Math.min(streak, 6)]);
    this.finish(this.hinted ? Math.floor((gained * (100 - this.question.hint_penalty)) / 100) : gained, streak);
  }
  open() {
    this.at++;
    this.screen = 'question';
    this.hinted = false;
    this.halved = false;
  }
}

/** Does one action on the page and in the model. An action that makes no sense now does nothing. */
async function act(action: Action, m: Model, page: Page, host: (action: 'pause' | 'resume') => Promise<void>) {
  if (action === 'refresh') {
    await page.reload();
    // The realm screen opens from the result, so a refresh goes one step back.
    if (m.screen === 'realm') m.screen = 'result';
    return;
  }
  if (action === 'pause' || action === 'resume') {
    if (m.paused === (action === 'pause')) return;
    await host(action);
    m.paused = !m.paused;
    return;
  }
  if (m.paused) return;
  if (action === 'next') {
    if (m.screen === 'question') return;
    if (m.screen === 'realm') {
      await page.getByRole('button', { name: 'Continue Quest' }).click();
      m.open();
    } else {
      await next(page).click();
      if (m.endsRealm) m.screen = 'realm';
      else m.open();
    }
    return;
  }
  if (m.screen !== 'question') return;
  switch (action) {
    case 'right':
    case 'wrong':
      await fillAnswer(page, m.question, action === 'right');
      await submit(page).click();
      if (action === 'right') m.right();
      else m.finish(0, 0);
      break;
    case 'hint':
      if (m.hinted) return;
      await page.getByRole('button', { name: /HINT/ }).click();
      m.hinted = true;
      break;
    case 'fifty':
      if (m.halved || !['mcq', 'outputpredict', 'visualmatch'].includes(m.question.type)) return;
      if (m.xp < COST.fifty) return;
      await page.getByRole('button', { name: /50\/50/ }).click();
      m.xp -= COST.fifty;
      m.halved = true;
      break;
    case 'skip':
      if (m.xp < COST.skip) return;
      await page.getByRole('button', { name: /SKIP/ }).click();
      m.xp -= COST.skip;
      m.finish(0, 0);
      if (m.endsRealm) m.screen = 'realm';
      else m.open();
      break;
  }
}

async function check(m: Model, page: Page) {
  await expect(page.getByRole('heading', { name: 'GAME PAUSED' })).toBeVisible({ visible: m.paused });
  await expect(page.getByText(`Question ${m.at + 1} of ${m.bank.length}`, { exact: true })).toBeVisible();
  await expect(xp(page)).toHaveText(String(m.xp));
  const combo = page.locator('.streak-combo .pixel-text');
  if (m.streak < 2) await expect(combo).toBeHidden();
  else await expect(combo).toHaveText(`x${COMBO[Math.min(m.streak, 6)]}`);
  if (m.paused) return;
  await expect(submit(page)).toBeVisible({ visible: m.screen === 'question' });
  await expect(page.getByText('REALM CONQUERED!')).toBeVisible({ visible: m.screen === 'realm' });
  if (m.screen === 'question') {
    expect((await shownQuestion(page, m.bank)).id).toBe(m.question.id);
    await expect(page.getByText('HINT', { exact: true })).toBeVisible({ visible: m.hinted });
  }
}

test('random play matches the model', async ({ browser }, info) => {
  test.setTimeout(FULL ? 45 * 60_000 : 5 * 60_000);
  // Short realms, so that many runs finish one.
  const { api, base, bank, stop } = await ownServer(3101 + info.parallelIndex, (all) =>
    ALL_REALMS.flatMap((realm) => all.filter((q) => q.realm === realm).slice(-3)),
  );
  try {
    await fc.assert(
      fc.property(fc.array(fc.constantFrom(...ACTIONS), { minLength: 1, maxLength: MAX_ACTIONS }), async (actions) => {
        const { code } = await api.createSession([...ALL_REALMS]);
        const page = await browser.newPage();
        try {
          await join(page, code, 'Ann', base);
          await api.act(code, 'start');
          const model = new Model(bank);
          await check(model, page);
          for (const action of actions) {
            await act(action, model, page, (change) => api.act(code, change));
            await check(model, page);
          }
        } finally {
          await page.close();
        }
      }),
      { seed: SEED, numRuns: RUNS, endOnFailure: true },
    );
  } finally {
    stop();
  }
});
