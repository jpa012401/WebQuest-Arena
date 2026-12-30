import { expect, type Page } from '@playwright/test';
import { io } from 'socket.io-client';
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join as joinPath } from 'node:path';
import { HOST_PIN } from '../../playwright.config.ts';
import type { Replies } from '../../src/shared/contracts/events.ts';
import type { Session, SessionSettings } from '../../src/shared/contracts/game.ts';
import type { Question } from '../../src/shared/contracts/question.ts';
import type { RealmId } from '../../src/shared/rules/constants.ts';
import type { SessionAction } from '../../src/shared/rules/session.ts';

const headers = { 'content-type': 'application/json' };

/** Does what the host pages do, without opening them. */
export async function hostApi(base: string) {
  const login = await fetch(`${base}/api/host/login`, { method: 'POST', headers, body: JSON.stringify({ pin: HOST_PIN }) });
  const cookie = login.headers.get('set-cookie')!.split(';')[0];
  const socket = io(base, { auth: { host: true }, extraHeaders: { cookie } });

  async function call<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
    const reply = await fetch(base + path, { method, headers: { ...headers, cookie }, body: JSON.stringify(body) });
    if (!reply.ok) throw new Error(`${method} ${path}: ${await reply.text()}`);
    return (reply.status === 204 ? undefined : await reply.json()) as T;
  }

  return {
    call,
    questions: () => call<Question[]>('/api/questions'),
    createSession: (enabledRealms: RealmId[], over: Partial<SessionSettings> = {}) =>
      call<Session>('/api/host/sessions', 'POST', {
        name: 'Class 1',
        settings: { enabledRealms, timeLimit: 'question', showLeaderboard: true, ...over },
      }),
    async act(code: string, action: SessionAction) {
      const reply = (await socket.emitWithAck('host:action', { code, action })) as { ok: boolean; data: Replies['host:action'] };
      if (!reply.ok) throw new Error(`${action} was refused: ${JSON.stringify(reply)}`);
    },
    close: () => socket.close(),
  };
}

/** Starts another server whose question bank holds only the questions `keep` returns. */
export async function ownServer(port: number, keep: (all: Question[]) => Question[]) {
  const base = `http://localhost:${port}`;
  const dir = mkdtempSync(joinPath(tmpdir(), 'webquest-e2e-'));
  const env = { ...process.env, PORT: String(port), HOST_PIN, DB_PATH: joinPath(dir, 'test.db') };
  const server = spawn('node', ['src/server/index.ts'], { env });
  await new Promise<void>((resolve, reject) => {
    server.stdout.once('data', () => resolve());
    server.once('exit', () => reject(new Error('The server did not start.')));
  });
  const api = await hostApi(base);
  const all = await api.questions();
  const kept = keep(all);
  for (const q of all) if (!kept.includes(q)) await api.call(`/api/questions/${q.id}`, 'DELETE');
  const stop = () => {
    api.close();
    server.kill();
  };
  return { api, base, bank: await api.questions(), stop };
}

export async function join(page: Page, code: string, nickname: string, base = '') {
  await page.goto(`${base}/`);
  await page.getByLabel('ENTER ROOM CODE').fill(code);
  await page.keyboard.press('Enter');
  await page.locator('#nickname').fill(nickname);
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'JOIN QUEST!' }).click();
  await page.waitForURL(/\/(lobby|play)$/);
}

const parts = (answer: string) => answer.split(',').map((part) => part.trim());
const squash = (text: string) => text.replace(/\s+/g, ' ').trim();

/** The question on screen, with its answer. */
export async function shownQuestion(page: Page, bank: Question[]): Promise<Question> {
  const card = page.locator('#question');
  const heading = squash(await card.locator('h2').innerText());
  const text = squash(await card.innerText());
  const named = bank.filter((q) => squash(q.question) === heading);
  // Some questions share their text and differ only in the code.
  const found = named.length > 1 ? named.filter((q) => text.includes(squash(q.code_snippet ?? ''))) : named;
  expect(found, `questions called "${heading}"`).toHaveLength(1);
  return found[0];
}

/** Every part of a wrong answer is wrong, so partial credit never applies. */
function wrongParts(q: Question): string[] {
  const right = parts(q.correct_answer);
  if (q.type === 'spoterror') {
    const lines = q.code_snippet!.split('\n').map((_, i) => String(i + 1));
    return lines.filter((line) => !right.includes(line)).slice(0, 1);
  }
  if (q.type === 'dragdrop' || q.type === 'matching') return [...right.slice(1), right[0]];
  return right.map(() => 'zzz');
}

/** Fills in an answer with the mouse and keyboard, without submitting it. */
export async function fillAnswer(page: Page, q: Question, isRight: boolean) {
  const card = page.locator('#question');
  const wanted = isRight ? parts(q.correct_answer) : wrongParts(q);
  switch (q.type) {
    case 'mcq':
    case 'outputpredict':
    case 'visualmatch':
    case 'truefalse': {
      const matches = q.options!.map((option) => option.toLowerCase() === q.correct_answer.toLowerCase());
      // Skips the options that 50/50 has removed.
      const enabled = await card.getByRole('radio').evaluateAll((all) => all.map((e) => !(e as HTMLButtonElement).disabled));
      await card.getByRole('radio').nth(matches.findIndex((match, i) => match === isRight && enabled[i])).click();
      break;
    }
    case 'code':
      await card.getByRole('textbox').fill(isRight ? q.correct_answer : 'zzz');
      break;
    case 'multiblanks':
      for (const [i, text] of wanted.entries()) await card.getByRole('textbox').nth(i).fill(text);
      break;
    case 'spoterror':
      for (const line of wanted) await card.locator('[data-option]').nth(Number(line) - 1).click();
      break;
    case 'matching':
      for (const [i, text] of wanted.entries()) {
        await card.locator(`[data-key="${i + 1}"]`).click();
        const labels = await card.locator('[data-option]').evaluateAll((all) => all.map((e) => e.getAttribute('aria-label')!));
        await card.locator('[data-option]').nth(labels.findIndex((label) => /^[A-H]: /.test(label) && label.slice(3) === text)).click();
      }
      break;
    case 'dragdrop':
      for (const [i, text] of wanted.entries()) {
        for (;;) {
          const handles = card.locator('[data-option]');
          const labels = await handles.evaluateAll((all) => all.map((e) => e.getAttribute('aria-label')!));
          if (labels.findIndex((label) => label.replace(/^Item \d+: /, '') === text) <= i) break;
          await card.getByRole('button', { name: `Move ${text} up`, exact: true }).click();
        }
      }
      break;
  }
}

export const submit = (page: Page) => page.getByRole('button', { name: 'SUBMIT' });
export const next = (page: Page) => page.getByRole('button', { name: 'NEXT', exact: true });
export const xp = (page: Page) => page.locator('.xp-counter-animate');
