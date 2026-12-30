// @vitest-environment jsdom
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, test, vi } from 'vitest';
import { ReviewContent } from '../features/review/ReviewContent.tsx';
import { sampleReview } from '../features/review/sampleReview.ts';
import { playerToken } from '../lib/playerToken.ts';
import { fakeApi, renderAt } from '../testing.tsx';
import { ReviewPage } from './ReviewPage.tsx';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
});

const dots = () => within(screen.getByRole('list', { name: 'Questions' })).getAllByRole('button');
const card = () => screen.getByRole('region', { name: 'Question review' });
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));

test('without a player there is nothing to show', () => {
  const calls = fakeApi({});
  renderAt('/review', <ReviewPage />);
  expect(screen.getByText('NO QUEST DATA FOUND')).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Return Home' }).getAttribute('href')).toBe('/');
  expect(calls).toHaveLength(0);
});

test("loads this player's review with their token", async () => {
  playerToken.set({ token: 't1', nickname: 'Ann', code: 'ABCDEF' });
  let auth: unknown;
  fakeApi({
    'GET /api/player/review': (_body, init) => {
      auth = (init.headers as Record<string, string>).authorization;
      return { body: sampleReview };
    },
  });
  renderAt('/review', <ReviewPage />);
  await waitFor(() => screen.getByText('QUEST REVIEW'));
  expect(auth).toBe('Bearer t1');
  expect(screen.getByText('78')).toBeTruthy();
  expect(screen.getByText('40%')).toBeTruthy();
});

test('says what went wrong and tries again', async () => {
  playerToken.set({ token: 't1', nickname: 'Ann', code: 'ABCDEF' });
  let up = false;
  fakeApi({
    'GET /api/player/review': () =>
      up ? { body: sampleReview } : { status: 500, body: { error: { code: 'INTERNAL', message: 'It broke.' } } },
  });
  renderAt('/review', <ReviewPage />);
  await waitFor(() => screen.getByText('It broke.'));
  up = true;
  click('Try again');
  await waitFor(() => screen.getByText('QUEST REVIEW'));
});

test('a review with no answers yet says so', () => {
  renderAt('/review', <ReviewContent review={{ ...sampleReview, answers: [] }} allowRetry />);
  expect(screen.getByText('No questions answered yet.')).toBeTruthy();
});

test('steps through the questions by button and arrow key', async () => {
  const user = userEvent.setup();
  renderAt('/review', <ReviewContent review={sampleReview} allowRetry />);
  expect(within(card()).getByText('Question 1 of 5')).toBeTruthy();
  expect(screen.getByRole<HTMLButtonElement>('button', { name: /Previous/ }).disabled).toBe(true);
  click(/^Next/);
  await user.keyboard('{ArrowRight}');
  expect(within(card()).getByText('Question 3 of 5')).toBeTruthy();
  await user.keyboard('{ArrowLeft}');
  expect(within(card()).getByText('Question 2 of 5')).toBeTruthy();
  fireEvent.click(dots()[4]);
  expect(screen.getByRole<HTMLButtonElement>('button', { name: /^Next/ }).disabled).toBe(true);
});

test('filters by realm', () => {
  renderAt('/review', <ReviewContent review={sampleReview} allowRetry />);
  expect(dots()).toHaveLength(5);
  click(/^Style Sanctuary/);
  expect(dots()).toHaveLength(2);
  expect(within(card()).getByText('Question 4?')).toBeTruthy();
  click(/^All/);
  expect(dots()).toHaveLength(5);
});

test('says how each question ended, and shows the right answer', () => {
  renderAt('/review', <ReviewContent review={sampleReview} allowRetry />);
  const ended = (i: number) => {
    fireEvent.click(dots()[i]);
    return within(card()).getByRole('status').textContent;
  };
  expect(ended(0)).toContain('Correct');
  expect(ended(2)).toContain('Partially correct (1/3)');
  expect(ended(3)).toContain('Skipped');
  expect(ended(4)).toContain('No answer');
  expect(within(card()).getByText('Because 5.')).toBeTruthy();
  expect(within(card()).getByText('a === b')).toBeTruthy();
  expect(document.body.textContent).not.toContain('__SKIPPED__');
});

test('retry lists only questions that were not fully right, and leaves the score alone', async () => {
  const user = userEvent.setup();
  renderAt('/review', <ReviewContent review={sampleReview} allowRetry />);
  click(/Retry Wrong Answers/);
  expect(dots()).toHaveLength(3);
  expect(within(card()).queryByText('Because 3.')).toBeNull();

  fireEvent.click(dots()[1]);
  click('Submit Answer');
  expect(screen.getByText('Please select or enter an answer')).toBeTruthy();
  await user.click(within(card()).getByRole('radio', { name: /Option B/ }));
  click('Submit Answer');
  expect(within(card()).getByText(/Not quite/)).toBeTruthy();
  click('Try Again');
  await user.click(within(card()).getByRole('radio', { name: /Option A/ }));
  click('Submit Answer');
  expect(within(card()).getByText('Correct! Great job! (2 attempts)')).toBeTruthy();
  expect(screen.getByText('Corrected: 1 / 3')).toBeTruthy();
  expect(screen.getByText('40%')).toBeTruthy();

  click('Next Question');
  await user.type(within(card()).getByRole('textbox'), '===');
  await user.keyboard('{Enter}');
  expect(screen.getByText('Corrected: 2 / 3')).toBeTruthy();
  click('Exit Retry Mode');
  expect(dots()).toHaveLength(5);
  expect(screen.getByText('40%')).toBeTruthy();
});

test('correcting everything ends with a celebration', async () => {
  const user = userEvent.setup();
  const review = { ...sampleReview, answers: [sampleReview.answers[0], sampleReview.answers[4]] };
  renderAt('/review', <ReviewContent review={review} allowRetry />);
  click(/Retry Wrong Answers/);
  await user.type(within(card()).getByRole('textbox'), '==={Enter}');
  click('Next Question');
  expect(screen.getByText('ALL CORRECTED!')).toBeTruthy();
  click('Continue Reviewing');
  expect(dots()).toHaveLength(2);
});

test('no retry for a perfect score, or when it is not allowed', () => {
  renderAt('/review', <ReviewContent review={sampleReview} allowRetry={false} />);
  expect(screen.queryByRole('button', { name: /Retry/ })).toBeNull();
  cleanup();
  renderAt('/review', <ReviewContent review={{ ...sampleReview, answers: sampleReview.answers.slice(0, 2) }} allowRetry />);
  expect(screen.queryByRole('button', { name: /Retry/ })).toBeNull();
  expect(screen.getByText("Excellent work! You've mastered all topics!")).toBeTruthy();
});
