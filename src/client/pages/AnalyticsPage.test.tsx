// @vitest-environment jsdom
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, test, vi } from 'vitest';
import type { CommonError, PlayerStats, QuestionStats, SessionOverview } from '../../shared/contracts/api.ts';
import type { Session } from '../../shared/contracts/game.ts';
import { sampleReview } from '../features/review/sampleReview.ts';
import { fakeApi, renderAt } from '../testing.tsx';
import { AnalyticsPage } from './AnalyticsPage.tsx';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const session: Session = {
  code: 'ABCDEF', name: 'Class 1', status: 'completed', createdAt: 0, startedAt: 0, endedAt: 600_000,
  settings: { enabledRealms: [1, 2], timeLimit: null, showLeaderboard: true },
};
const overview: SessionOverview = {
  session,
  stats: {
    totalAnswers: 40, correctAnswers: 30, accuracyPct: 75, avgTimeMs: 12_000,
    totalPlayers: 4, finishedPlayers: 3, avgXp: 210, maxXp: 300, minXp: 20,
  },
  realms: [{ realm: 1, totalAnswers: 20, correctAnswers: 18, accuracyPct: 90, avgTimeMs: 9000 }],
  topPlayers: [{ id: 'ann', nickname: 'Ann', avatar: '🧙', rank: 1, xp: 300 }],
};
const empty: SessionOverview = {
  session,
  stats: { ...overview.stats, totalAnswers: 0, correctAnswers: 0, accuracyPct: 0, avgTimeMs: 0 },
  realms: [],
  topPlayers: [],
};
const player: PlayerStats = {
  id: 'ann', nickname: 'Ann', avatar: '🧙', rank: 1, xp: 300, realm: 2, overall: 10, total: 12, status: 'playing',
  correct: 9, answered: 10, accuracyPct: 90, avgTimeMs: 8000, badges: [],
};
const question: QuestionStats = {
  questionId: 5, realm: 1, question: 'What is <p>?', type: 'mcq', attempts: 4, correct: 1, accuracyPct: 25, avgTimeMs: 7000,
};
const mistake: CommonError = { questionId: 5, realm: 1, question: 'What is <p>?', correctAnswer: 'p', given: 'b', count: 3 };

const BASE = 'GET /api/analytics/sessions/ABCDEF';
function show(search: string, data: { overview: SessionOverview; players: unknown[]; questions: unknown[]; errors: unknown[] }) {
  fakeApi({
    'GET /api/host/sessions': () => ({ body: [{ ...session, playerCount: 4 }] }),
    [BASE]: () => ({ body: data.overview }),
    [`${BASE}/players`]: () => ({ body: data.players }),
    [`${BASE}/questions`]: () => ({ body: data.questions }),
    [`${BASE}/common-errors`]: () => ({ body: data.errors }),
    'GET /api/analytics/players/ann': () => ({ body: sampleReview }),
  });
  renderAt('/host/analytics', <AnalyticsPage />, undefined, search);
}
const full = { overview, players: [player], questions: [question], errors: [mistake] };
const tab = (name: string) => screen.getByRole('tab', { name });

test('the picker opens a session', async () => {
  show('', full);
  fireEvent.click(await screen.findByRole('link', { name: /Class 1/ }));
  expect(await screen.findByText('75%')).toBeTruthy();
  expect(screen.getByRole('heading', { name: 'Class 1' })).toBeTruthy();
});

test('the address opens a session, with its summary', async () => {
  show('?session=ABCDEF', full);
  expect(await screen.findByText('75%')).toBeTruthy();
  expect(screen.getByText('Avg Time').parentElement?.textContent).toContain('12s');
  expect(screen.getByRole('tabpanel', { name: 'Overview' }).textContent).toContain('90%');
});

test('the tabs work from the keyboard', async () => {
  show('?session=ABCDEF', full);
  const user = userEvent.setup();
  (await screen.findByRole('tab', { name: 'Overview' })).focus();
  await user.keyboard('{ArrowRight}');
  expect(document.activeElement).toBe(tab('Players'));
  expect(tab('Players').getAttribute('aria-selected')).toBe('true');
  expect(await within(screen.getByRole('tabpanel', { name: 'Players' })).findByText('10 / 12')).toBeTruthy();
  await user.keyboard('{End}');
  expect(await screen.findByText(/3 times/)).toBeTruthy();
  await user.keyboard('{ArrowRight}');
  expect(document.activeElement).toBe(tab('Overview'));
  await user.keyboard('{ArrowLeft}{Home}{ArrowRight}{ArrowRight}');
  expect(await within(screen.getByRole('tabpanel', { name: 'Questions' })).findByText('What is <p>?')).toBeTruthy();
  // Only the chosen tab is a Tab stop.
  expect(screen.getAllByRole('tab').map((t) => t.tabIndex)).toEqual([-1, -1, 0, -1]);
});

test('a session without answers says so in every tab', async () => {
  show('?session=ABCDEF', { overview: empty, players: [], questions: [], errors: [] });
  expect(await screen.findByText('No answers yet')).toBeTruthy();
  fireEvent.click(tab('Players'));
  expect(await screen.findByText('No players yet')).toBeTruthy();
  fireEvent.click(tab('Questions'));
  expect(await screen.findByText('No answers yet')).toBeTruthy();
  fireEvent.click(tab('Common Errors'));
  expect(await screen.findByText(/No mistakes/)).toBeTruthy();
  expect(document.body.textContent).not.toContain('NaN');
});

test('a player opens as a review without retry, and goes back to the players', async () => {
  show('?session=ABCDEF&tab=players', full);
  fireEvent.click(await screen.findByRole('link', { name: 'Ann' }));
  expect(await screen.findByText('Question 1 of 5')).toBeTruthy();
  expect(screen.queryByRole('button', { name: /Retry/ })).toBeNull();
  fireEvent.click(screen.getByRole('link', { name: /Back to players/ }));
  expect(await screen.findByRole('tabpanel', { name: 'Players' })).toBeTruthy();
});

test('exports as JSON or CSV', async () => {
  show('?session=ABCDEF', full);
  const link = await screen.findByRole('link', { name: 'Export JSON' });
  expect(link.getAttribute('href')).toBe('/api/analytics/sessions/ABCDEF/export?format=json');
  expect(screen.getByRole('link', { name: 'Export CSV' }).getAttribute('href')).toMatch(/format=csv$/);
});

test('an unknown session shows the reason and the way back', async () => {
  fakeApi({ [BASE]: () => ({ status: 404, body: { error: { code: 'NOT_FOUND', message: 'No such room.' } } }) });
  renderAt('/host/analytics', <AnalyticsPage />, undefined, '?session=ABCDEF');
  expect((await screen.findByRole('alert')).textContent).toContain('No such room.');
  expect(screen.getByRole('link', { name: 'All sessions' })).toBeTruthy();
});
