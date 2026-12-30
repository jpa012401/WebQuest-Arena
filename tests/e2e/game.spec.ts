import { expect, test, type Page } from '@playwright/test';
import { HOST_PIN } from '../../playwright.config.ts';
import type { Question } from '../../src/shared/contracts/question.ts';
import { fillAnswer, hostApi, join, next, shownQuestion, submit } from './helpers.ts';

/** Answers until the end and returns the final score on screen. */
async function playToEnd(page: Page, bank: Question[], total: number, at: (n: number) => Promise<void> = async () => {}) {
  for (let n = 1; n <= total; n++) {
    await expect(page.getByText(`Question ${n} of ${total}`, { exact: true })).toBeVisible();
    await fillAnswer(page, await shownQuestion(page, bank), n % 3 !== 0);
    await at(n);
    await submit(page).click();
    await next(page).click();
  }
  await page.getByRole('button', { name: 'View Results' }).click();
  await expect(page.getByText('QUEST COMPLETE!')).toBeVisible();
  return (await page.getByText(/^\d+ XP$/).last().innerText()).replace(' XP', '');
}

test('a full game: host, two students, a refresh, a pause and a late joiner', async ({ page: host, browser, baseURL }) => {
  const api = await hostApi(baseURL!);
  const bank = await api.questions();
  api.close();
  const total = bank.filter((q) => q.realm === 7).length;
  const [ann, bob] = await Promise.all([browser.newPage(), browser.newPage()]);

  await host.goto('/host');
  await host.getByLabel('Host PIN').fill(HOST_PIN);
  await host.keyboard.press('Enter');
  await host.getByRole('button', { name: '+ Create New Session' }).click();
  await host.getByLabel('Session Name').fill('Full game');
  for (const box of await host.getByRole('group', { name: 'Enabled Realms' }).getByRole('checkbox').all()) {
    if (!(await box.evaluate((e) => e.parentElement!.textContent.startsWith('7')))) await box.uncheck();
  }
  await host.getByRole('button', { name: 'Create Session' }).click();
  await host.waitForURL(/code=/);
  const code = new URL(host.url()).searchParams.get('code')!;

  await join(ann, code, 'Ann');
  await host.getByRole('button', { name: 'START GAME' }).click();
  const annScore = await playToEnd(ann, bank, total, async (n) => {
    if (n === 2) {
      await ann.reload();
      await fillAnswer(ann, await shownQuestion(ann, bank), true);
    }
    if (n === 4) {
      await host.getByRole('button', { name: 'PAUSE GAME' }).click();
      await expect(ann.getByText('GAME PAUSED')).toBeVisible();
      await host.getByRole('button', { name: 'RESUME GAME' }).click();
      await expect(ann.getByText('GAME PAUSED')).toBeHidden();
    }
  });
  await join(bob, code, 'Bob');
  const bobScore = await playToEnd(bob, bank, total);

  await host.getByRole('button', { name: 'END GAME' }).click();
  await host.getByRole('dialog').getByRole('button', { name: /End/ }).click();
  for (const [page, score] of [[ann, annScore], [bob, bobScore]] as const) {
    await page.goto('/review');
    await expect(page.getByText('TOTAL XP').locator('..')).toContainText(score);
    await expect(page.getByText(`Question 1 of ${total}`, { exact: true })).toBeVisible();
  }

  await host.getByRole('link', { name: 'VIEW ANALYTICS' }).click();
  await host.getByRole('tab', { name: 'Players' }).click();
  await expect(host.getByRole('row', { name: /Ann/ }).getByRole('cell').nth(3)).toHaveText(annScore);
  await expect(host.getByRole('row', { name: /Bob/ }).getByRole('cell').nth(3)).toHaveText(bobScore);
});
