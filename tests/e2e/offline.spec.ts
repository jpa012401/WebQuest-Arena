import { expect, test } from '@playwright/test';
import { HOST_PIN } from '../../playwright.config.ts';
import { hostApi, join } from './helpers.ts';

test('no page needs the internet', async ({ page, context, baseURL }) => {
  const outside: string[] = [];
  const isOurs = (url: string) => new URL(url).host === new URL(baseURL!).host;
  await context.route(
    (url) => !isOurs(url.href),
    (route) => {
      outside.push(route.request().url());
      return route.abort();
    },
  );
  page.on('websocket', (socket) => {
    if (!isOurs(socket.url())) outside.push(socket.url());
  });
  // The content policy would stop a request before it could be recorded above.
  page.on('console', (message) => {
    if (message.text().includes('Content Security Policy')) outside.push(message.text());
  });

  const api = await hostApi(baseURL!);
  const { code } = await api.createSession([7]);
  await join(page, code, 'Ann');
  await expect(page.getByText('Ann').first()).toBeVisible();
  await api.act(code, 'start');
  await expect(page.getByRole('button', { name: 'SUBMIT' })).toBeVisible();
  await api.act(code, 'end');
  await page.waitForURL('**/review');
  api.close();
  await page.goto('/nothing-here');
  await expect(page.getByText('PAGE NOT FOUND')).toBeVisible();

  await page.goto('/host');
  await page.getByLabel('Host PIN').fill(HOST_PIN);
  await page.keyboard.press('Enter');
  await expect(page.getByText('ALL SESSIONS')).toBeVisible();
  await page.goto(`/host?code=${code}`);
  await expect(page.getByText('GAME CONTROLS')).toBeVisible();
  await page.goto('/host/questions');
  await page.getByRole('button', { name: '+ Add Question' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.goto(`/host/analytics?session=${code}`);
  await expect(page.getByText('REALM PERFORMANCE')).toBeVisible();

  const fonts = await page.evaluate(async () => {
    await document.fonts.ready;
    return [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family.replace(/"/g, ''));
  });
  expect(fonts.sort()).toEqual(['Press Start 2P', 'VT323']);
  expect(outside).toEqual([]);
});
