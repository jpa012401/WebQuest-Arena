// @vitest-environment jsdom
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { AnswerResult, OpenQuestion, PlayState } from '../../shared/contracts/game.ts';
import { BADGES } from '../../shared/rules/badges.ts';
import type { PlayerConnection } from '../lib/usePlayerSocket.ts';
import { connection, playState, renderAt } from '../testing.tsx';
import { PlayPage } from './PlayPage.tsx';

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const click = async (name: string | RegExp) => {
  fireEvent.click(screen.getByRole('button', { name }));
  await pass(0);
};
const button = (name: string | RegExp) => screen.queryByRole<HTMLButtonElement>('button', { name });
const spoken = () => document.getElementById('sr-announcer')?.textContent;

const open = (over: Partial<OpenQuestion> = {}): OpenQuestion => ({
  id: 7, realm: 1, type: 'mcq', difficulty: 1, question: 'Pick a tag', code_snippet: null, options: ['p', 'b', 'i', 'u'],
  left_items: null, right_items: null, xp_value: 10, hint_penalty: 25, multi_select: false, removed_options: [],
  error_count: null, blank_count: null, target_css: null, deadline: null, limitMs: null, hint: null, powerups: [], ...over,
});
const answered = (over: Partial<AnswerResult> = {}): AnswerResult => ({
  questionId: 7, outcome: 'correct', given: 'p', correctAnswer: 'p', explanation: 'P is a paragraph.', xpEarned: 22,
  speedBonus: 5, multiplier: 1.5, hintPenaltyPct: 0, correctCount: 1, totalCount: 1, totalXp: 22, streak: 3,
  newBadges: [], realmComplete: null, questComplete: null, ...over,
});
const asking = (question: Partial<OpenQuestion> = {}, over: Partial<PlayState> = {}) =>
  playState({ phase: 'question', question: open(question), ...over });
const showing = (result: AnswerResult, over: Partial<PlayState> = {}) =>
  playState({ phase: 'result', result, player: { ...playState().player, xp: result.totalXp, streak: result.streak }, ...over });

type Replies = Record<string, unknown>;

/** A game whose requests answer from `replies`. Each refresh shows the next of `states`. */
function play(state: PlayState, replies: Replies = {}, states: PlayState[] = [], over: Partial<PlayerConnection> = {}) {
  const ask = vi.fn((event: string) => {
    const reply = replies[event] ?? null;
    return reply instanceof Error ? Promise.reject(reply) : Promise.resolve(reply);
  });
  let current = connection({ state, ...over });
  const refresh = vi.fn(() => {
    const next = states.shift();
    if (next) show({ state: next });
    return Promise.resolve();
  });
  const wired = { ask: ask as unknown as PlayerConnection['ask'], refresh };
  const view = renderAt('/play', <PlayPage />, { ...current, ...wired });
  function show(change: Partial<PlayerConnection>) {
    current = { ...current, ...change };
    view.update({ ...current, ...wired });
  }
  const asked = (event: string) => ask.mock.calls.filter(([name]) => name === event);
  return { asked, refresh, show: (change: Partial<PlayerConnection>) => act(() => show(change)) };
}

test('opens the first question once', async () => {
  const { asked, show } = play(playState({ phase: 'ready' }));
  await pass(0);
  show({ state: playState({ phase: 'ready' }) });
  await pass(1000);
  expect(asked('play:next')).toHaveLength(1);
});

test('waits out a pause before the first question', async () => {
  const { asked, show } = play(playState({ phase: 'ready', paused: true }));
  await pass(1000);
  expect(screen.getByRole('dialog', { name: 'GAME PAUSED' })).toBeTruthy();
  expect(asked('play:next')).toHaveLength(0);
  show({ state: playState({ phase: 'ready' }) });
  await pass(1000);
  expect(asked('play:next')).toHaveLength(1);
});

test('an ended game goes to the review, live and on a fresh load', () => {
  const { show } = play(asking());
  show({ state: playState({ phase: 'ended' }) });
  expect(screen.getByText('went to /review')).toBeTruthy();
  cleanup();
  play(playState({ phase: 'ended' }));
  expect(screen.getByText('went to /review')).toBeTruthy();
});

test('a game that has not started goes back to the lobby', () => {
  play(playState());
  expect(screen.getByText('went to /lobby')).toBeTruthy();
});

test('shows the question, its place and the realm', () => {
  play(asking({}, { progress: { realm: 2, inRealm: 2, realmTotal: 4, overall: 5, total: 9 } }));
  expect(screen.getByText('Pick a tag')).toBeTruthy();
  expect(screen.getByText('Question 6 of 9')).toBeTruthy();
  expect(screen.getByRole('heading', { name: 'Style Sanctuary' })).toBeTruthy();
  expect(screen.getByText('2/4')).toBeTruthy();
  expect(screen.getByText('+10 XP')).toBeTruthy();
});

test('counts down on the server clock, warns, and sends the current answer once at zero', async () => {
  const deadline = Date.now() + 60_000 + 20_000;
  const { asked } = play(asking({ deadline, limitMs: 30_000 }), {}, [], { clockOffset: 60_000 });
  expect(screen.getByRole('timer').textContent).toBe('20s');
  fireEvent.click(screen.getByRole('radio', { name: /Option B/ }));
  await pass(9_000);
  expect(screen.getByRole('timer').className).not.toContain('timer-warning');
  await pass(1_000);
  expect(screen.getByRole('timer').textContent).toBe('10s');
  expect(screen.getByRole('timer').className).toContain('timer-warning');
  await pass(9_500);
  expect(asked('play:answer')).toHaveLength(0);
  await pass(10_000);
  expect(asked('play:answer')).toEqual([['play:answer', { questionId: 7, answer: 'b' }]]);
});

test('at zero an empty answer is sent too', async () => {
  const { asked } = play(asking({ deadline: Date.now() + 1000, limitMs: 30_000 }));
  await pass(5_000);
  expect(asked('play:answer')).toEqual([['play:answer', { questionId: 7, answer: '' }]]);
});

test('time that runs out while offline is sent on return', async () => {
  const { asked, show } = play(asking({ deadline: Date.now() + 1000, limitMs: 30_000 }));
  show({ status: 'offline' });
  await pass(2_000);
  expect(asked('play:answer')).toHaveLength(0);
  show({ status: 'online' });
  await pass(500);
  expect(asked('play:answer')).toHaveLength(1);
});

test('submitting nothing by hand asks for an answer', async () => {
  const { asked } = play(asking());
  await click('SUBMIT');
  expect(screen.getByText('Please select an answer')).toBeTruthy();
  expect(asked('play:answer')).toHaveLength(0);
});

test('two quick submits send one answer', async () => {
  const { asked } = play(asking());
  fireEvent.click(screen.getByRole('radio', { name: /Option A/ }));
  fireEvent.click(screen.getByRole('button', { name: 'SUBMIT' }));
  await click('SUBMIT');
  expect(asked('play:answer')).toHaveLength(1);
});

test('power-ups: only the ones that can work, and only with enough XP', () => {
  const rich = { player: { ...playState().player, xp: 15 } };
  play(asking({ type: 'code', options: null }, rich));
  expect(button(/FREEZE/)).toBeNull();
  expect(button(/50\/50/)).toBeNull();
  expect(button(/SKIP/)?.disabled).toBe(false);
  cleanup();
  play(asking({ deadline: Date.now() + 9000, limitMs: 9000 }, rich));
  expect(button(/FREEZE/)?.disabled).toBe(false);
  expect(button(/50\/50/)?.disabled).toBe(true);
  cleanup();
  play(asking({ deadline: Date.now() + 9000, limitMs: 9000, powerups: ['timeFreeze'] }, rich));
  expect(button(/FREEZE/)?.disabled).toBe(true);
});

test('Time Freeze holds the timer for ten seconds', async () => {
  const xp = { player: { ...playState().player, xp: 50 } };
  const deadline = Date.now() + 20_000;
  const reply = { xp: 35, removedOptions: [], deadline: deadline + 10_000, result: null, newBadges: [] };
  play(asking({ deadline, limitMs: 30_000 }, xp), { 'play:powerup': reply }, [
    asking({ deadline: deadline + 10_000, limitMs: 30_000, powerups: ['timeFreeze'] }, xp),
  ]);
  await click(/FREEZE/);
  expect(screen.getByText('⏸️ Timer frozen for 10 seconds!')).toBeTruthy();
  await pass(8_000);
  expect(screen.getByRole('timer').textContent).toContain('20s');
  await pass(7_000);
  expect(screen.getByRole('timer').textContent).toContain('15s');
});

test('50/50 drops a chosen option that it removed', async () => {
  const xp = { player: { ...playState().player, xp: 50 } };
  const reply = { xp: 30, removedOptions: ['b', 'i'], deadline: null, result: null, newBadges: [] };
  const { asked } = play(asking({}, xp), { 'play:powerup': reply }, [
    asking({ removed_options: ['b', 'i'], powerups: ['fiftyFifty'] }, xp),
  ]);
  fireEvent.click(screen.getByRole('radio', { name: /Option B/ }));
  await click(/50\/50/);
  await click('SUBMIT');
  expect(asked('play:answer')).toHaveLength(0);
});

test('Skip moves straight on, but still shows a finished realm', async () => {
  const xp = { player: { ...playState().player, xp: 50 } };
  const skipped = answered({ outcome: 'skipped', given: '', xpEarned: 0, totalXp: 40, streak: 0 });
  const reply = { xp: 40, removedOptions: [], deadline: null, result: skipped, newBadges: [] };
  const first = play(asking({}, xp), { 'play:powerup': reply }, [showing(skipped)]);
  await click(/SKIP/);
  expect(first.asked('play:next')).toHaveLength(1);
  cleanup();
  const last = { ...skipped, realmComplete: { realm: 1, scorePct: 0, timeMs: 1000, bonusXp: 50, nextRealm: 2 } as const };
  const second = play(asking({}, xp), { 'play:powerup': { ...reply, result: last } }, [showing(last)]);
  await click(/SKIP/);
  expect(screen.getByText('REALM CONQUERED!')).toBeTruthy();
  expect(second.asked('play:next')).toHaveLength(0);
});

test('a hint costs a share of the XP and is shown', async () => {
  const reply = { text: 'Starts with p', penaltyPct: 25, newBadges: [] };
  const { asked } = play(asking(), { 'play:hint': reply }, [asking({ hint: 'Starts with p' })]);
  await click(/HINT \(-25% XP\)/);
  expect(asked('play:hint')).toHaveLength(1);
  expect(screen.getByText('Starts with p')).toBeTruthy();
  expect(screen.getByText('Hint used! XP reduced by 25%')).toBeTruthy();
  expect(button(/HINT/)?.disabled).toBe(true);
});

test('a right answer shows the XP breakdown and explanation, then Next asks for the next question', async () => {
  const result = answered();
  const { asked } = play(asking(), { 'play:answer': result }, [showing(result)]);
  fireEvent.click(screen.getByRole('radio', { name: /Option A/ }));
  await click('SUBMIT');
  expect(screen.getByText('Correct! +22 XP')).toBeTruthy();
  expect(screen.getByText('P is a paragraph.')).toBeTruthy();
  for (const part of ['XP EARNED', 'Base: +10', '⚡ Speed: +5', '🔥 Streak: x1.5']) expect(screen.getByText(part)).toBeTruthy();
  expect(screen.getByText('Pick a tag')).toBeTruthy();
  expect(button('SUBMIT')).toBeNull();
  expect(document.activeElement).toBe(button('NEXT'));
  await pass(1500);
  expect(screen.queryByText('XP EARNED')).toBeNull();
  expect(spoken()).toBe('Correct! You earned 22 XP. Press Enter or Space for next question.');
  await click('NEXT');
  expect(asked('play:next')).toHaveLength(1);
});

test.each([
  [
    { outcome: 'partial', given: 'p', correctCount: 1, totalCount: 2, xpEarned: 3 },
    'Partially Correct! 1/2 (50%) +3 XP',
    'Partially correct. 1 of 2 correct. You earned 3 XP. The correct answer was p. Press Enter or Space for next question.',
  ],
  [{ outcome: 'wrong', given: 'b', xpEarned: 0 }, 'Wrong!', 'Incorrect. The correct answer was p. Press Enter or Space for next question.'],
  [{ outcome: 'timeout', given: '', xpEarned: 0 }, "Time's up!", "Time's up. The correct answer was p. Press Enter or Space for next question."],
] as const)('tells the student and the screen reader: %o', async (over, title, announcement) => {
  const result = answered(over);
  play(asking(), { 'play:answer': result }, [showing(result)]);
  fireEvent.click(screen.getByRole('radio', { name: /Option B/ }));
  await click('SUBMIT');
  expect(screen.getByText(title)).toBeTruthy();
  expect(screen.getByText('Correct answer:').parentElement?.textContent).toContain('p');
  await pass(200);
  expect(spoken()).toBe(announcement);
});

test('the level comes first, then all new badges together', async () => {
  const result = answered({ totalXp: 120, newBadges: [BADGES[0], BADGES[1]] });
  play(asking({}, { player: { ...playState().player, xp: 98 } }), { 'play:answer': result }, [showing(result)]);
  fireEvent.click(screen.getByRole('radio', { name: /Option A/ }));
  await click('SUBMIT');
  await pass(1500);
  expect(screen.getByText('LEVEL UP!')).toBeTruthy();
  expect(screen.getByText('You are now an Apprentice!')).toBeTruthy();
  await pass(2500);
  expect(screen.queryByText('LEVEL UP!')).toBeNull();
  expect(screen.getByText('BADGES EARNED!')).toBeTruthy();
  expect(screen.getByText(BADGES[0].name)).toBeTruthy();
  expect(screen.getByText(BADGES[1].name)).toBeTruthy();
  await pass(3000);
  expect(screen.queryByText(/EARNED!/)).toBeNull();
});

test('a refresh on a result shows it without celebrating again', async () => {
  const { asked } = play(showing(answered({ newBadges: [BADGES[0]] })));
  await pass(0);
  expect(screen.getByText('Correct! +22 XP')).toBeTruthy();
  expect(screen.queryByText('XP EARNED')).toBeNull();
  expect(screen.queryByText(/EARNED!/)).toBeNull();
  await click('NEXT');
  expect(asked('play:next')).toHaveLength(1);
});

const realmComplete = { realm: 1, scorePct: 80, timeMs: 75_000, bonusXp: 50, nextRealm: 2 } as const;

test('a finished realm shows its screen before the next question', async () => {
  const { asked } = play(showing(answered({ realmComplete })));
  await click('NEXT');
  expect(screen.getByText('REALM CONQUERED!')).toBeTruthy();
  for (const part of ['+50 XP Bonus', 'Score: 80%', 'Time: 1:15']) expect(screen.getByText(part)).toBeTruthy();
  expect(asked('play:next')).toHaveLength(0);
  await click('Continue Quest');
  expect(asked('play:next')).toHaveLength(1);
});

const lastResult = answered({
  totalXp: 340,
  realmComplete: { ...realmComplete, nextRealm: null },
  questComplete: { totalXp: 340, timeMs: 90_000, badges: [BADGES[0], BADGES[2]] },
});

test('the last answer leads through the realm to the final screen', async () => {
  const done = showing(lastResult, { phase: 'finished' });
  const { asked } = play(asking(), { 'play:answer': lastResult }, [done]);
  fireEvent.click(screen.getByRole('radio', { name: /Option A/ }));
  await click('SUBMIT');
  await click('NEXT');
  expect(screen.getByText('REALM CONQUERED!')).toBeTruthy();
  await click('View Results');
  expect(screen.getByText('QUEST COMPLETE!')).toBeTruthy();
  expect(screen.getByText('340 XP')).toBeTruthy();
  expect(screen.getByText(BADGES[2].name)).toBeTruthy();
  expect(asked('play:next')).toHaveLength(0);
  fireEvent.click(screen.getByRole('link', { name: 'View Review' }));
  expect(screen.getByText('went to /review')).toBeTruthy();
});

test('a refresh after the last question opens the final screen', () => {
  play(showing(lastResult, { phase: 'finished' }));
  expect(screen.getByText('QUEST COMPLETE!')).toBeTruthy();
});

test('a pause covers the question and keeps the typed text and the time', async () => {
  const code = { type: 'code', options: null, limitMs: 30_000 } as const;
  const { asked, show } = play(asking({ ...code, deadline: Date.now() + 5_000 }));
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'half' } });
  show({ state: playState({ phase: 'question', paused: true }) });
  expect(screen.getByText('GAME PAUSED')).toBeTruthy();
  await pass(20_000);
  expect(asked('play:answer')).toHaveLength(0);
  show({ state: asking({ ...code, deadline: Date.now() + 5_000 }) });
  await pass(0);
  expect(screen.queryByText('GAME PAUSED')).toBeNull();
  expect(screen.getByRole<HTMLInputElement>('textbox').value).toBe('half');
  expect(screen.getByRole('timer').textContent).toBe('5s');
  expect(asked('play:answer')).toHaveLength(0);
});

test('says when the connection drops and comes back', () => {
  const { show } = play(asking());
  show({ status: 'offline' });
  expect(screen.getByText('CONNECTION LOST')).toBeTruthy();
  show({ status: 'online' });
  expect(screen.queryByText('CONNECTION LOST')).toBeNull();
  expect(screen.getByText('Reconnected successfully!')).toBeTruthy();
});

test('a refused request says why and looks at the game again', async () => {
  const { refresh } = play(asking(), { 'play:hint': new Error('x') });
  await click(/HINT/);
  expect(screen.getByText('Something went wrong. Please try again.')).toBeTruthy();
  expect(refresh).toHaveBeenCalled();
});

const board = (...ids: string[]) =>
  ids.map((id, i) => ({ id, nickname: id.toUpperCase(), avatar: '🧙', rank: i + 1, xp: 100 - i }));

test('the leaderboard shows the top five, my place and who moved', () => {
  const { show } = play(asking(), {}, [], { leaderboard: board('b', 'c', 'd', 'e', 'f', 'g', 'ann') });
  expect(screen.getByText('YOUR POSITION')).toBeTruthy();
  expect(screen.queryByText('G')).toBeNull();
  expect(screen.getByText('7.')).toBeTruthy();
  show({ leaderboard: board('b', 'ann', 'c', 'd', 'e', 'f', 'g') });
  expect(screen.queryByText('YOUR POSITION')).toBeNull();
  expect(screen.getByText('▲5')).toBeTruthy();
  expect(screen.getAllByText('▼1')).toHaveLength(3);
});

test('no leaderboard when the host hides it', () => {
  const session = { ...playState().session, showLeaderboard: false };
  play(asking({}, { session }));
  expect(screen.queryByText('TOP 5')).toBeNull();
});

test('shows the streak from two in a row, and the level', () => {
  const at = (streak: number) => asking({}, { player: { ...playState().player, xp: 150, streak } });
  const { show } = play(at(1));
  expect(screen.queryByText('COMBO ✨')).toBeNull();
  expect(screen.getByText('Lv.2')).toBeTruthy();
  expect(screen.getByText('100 to next')).toBeTruthy();
  show({ state: at(3) });
  expect(screen.getByText('COMBO ✨')).toBeTruthy();
  expect(screen.getByText('x1.5')).toBeTruthy();
});

test('the sound can be turned off and on', async () => {
  play(asking());
  await click('Sound On (Click to mute)');
  await click('Sound Off (Click to unmute)');
  expect(button('Sound On (Click to mute)')).toBeTruthy();
});
