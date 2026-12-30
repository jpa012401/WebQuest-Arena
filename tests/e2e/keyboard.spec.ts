import { expect, test, type Locator, type Page } from '@playwright/test';
import type { Question } from '../../src/shared/contracts/question.ts';
import { QUESTION_TYPES } from '../../src/shared/rules/constants.ts';
import { join, next, ownServer, shownQuestion } from './helpers.ts';

async function tabTo(page: Page, target: Locator, key: string) {
  for (let i = 0; i < 40; i++) {
    if (await target.evaluate((e) => e === document.activeElement)) return;
    await page.keyboard.press(key);
  }
  throw new Error('Tab never reached the control.');
}

async function answerWithKeys(page: Page, q: Question, tabKey: string) {
  const card = page.locator('#question');
  const right = q.correct_answer.split(',').map((part) => part.trim());
  const pressKeyOf = async (option: Locator) => page.keyboard.press((await option.getAttribute('data-key'))!.split(' ')[0]);
  switch (q.type) {
    case 'mcq':
    case 'outputpredict':
    case 'visualmatch':
    case 'truefalse':
      await pressKeyOf(card.getByRole('radio').nth(q.options!.indexOf(q.correct_answer)));
      break;
    case 'code':
      await expect(card.getByRole('textbox')).toBeFocused();
      await page.keyboard.type(q.correct_answer);
      break;
    case 'multiblanks':
      for (const [i, text] of right.entries()) {
        await expect(card.getByRole('textbox').nth(i)).toBeFocused();
        await page.keyboard.type(text);
        if (i < right.length - 1) await page.keyboard.press('Tab');
      }
      break;
    case 'spoterror':
      for (const line of right) await page.keyboard.press(line);
      break;
    case 'matching':
      for (const [i, text] of right.entries()) {
        await page.keyboard.press(String(i + 1));
        const labels = await card.locator('[data-option]').evaluateAll((all) => all.map((e) => e.getAttribute('aria-label')!));
        await page.keyboard.press(labels.find((label) => /^[A-H]: /.test(label) && label.slice(3) === text)![0]);
      }
      break;
    case 'dragdrop':
      for (const [i, text] of right.entries()) {
        const handle = card.getByRole('button', { name: new RegExp(`^Item \\d+: ${text.replace(/[^\w\s]/g, '\\$&')}$`) });
        await tabTo(page, handle, tabKey);
        while (!(await handle.getAttribute('aria-label'))!.startsWith(`Item ${i + 1}:`)) {
          await page.keyboard.press('Shift+ArrowUp');
        }
      }
      break;
  }
}

test('one question of each type, without a mouse', async ({ page, browserName }, info) => {
  // Safari on a Mac reaches buttons with Option+Tab unless full keyboard access is on.
  const tabKey = browserName === 'webkit' ? 'Alt+Tab' : 'Tab';
  const { api, base, bank: chosen, stop } = await ownServer(3101 + info.parallelIndex, (all) =>
    QUESTION_TYPES.map((type) => all.find((q) => q.type === type)!),
  );
  try {
    const session = await api.createSession([1, 2, 3, 4, 5, 6, 7]);
    await join(page, session.code, 'Ann', base);
    await api.act(session.code, 'start');

    const seen: string[] = [];
    for (let n = 1; n <= chosen.length; n++) {
      await expect(page.getByText(`Question ${n} of ${chosen.length}`, { exact: true })).toBeVisible();
      const q = await shownQuestion(page, chosen);
      await answerWithKeys(page, q, tabKey);
      await page.keyboard.press('Enter');
      await expect(page.getByText(/^Correct!/).first(), q.type).toBeVisible();
      await expect(next(page)).toBeFocused();
      seen.push(q.type);
      await page.keyboard.press('Space');
      const goOn = page.getByRole('button', { name: /Continue Quest|View Results/ });
      const following = page.getByText(`Question ${n + 1} of ${chosen.length}`, { exact: true });
      await expect(goOn.or(following).first()).toBeVisible();
      if (await goOn.isVisible()) {
        await tabTo(page, goOn, tabKey);
        await page.keyboard.press('Enter');
      }
    }
    await expect(page.getByText('QUEST COMPLETE!')).toBeVisible();
    expect(seen.sort()).toEqual([...QUESTION_TYPES].sort());
  } finally {
    stop();
  }
});
