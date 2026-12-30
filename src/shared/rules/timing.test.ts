import { expect, test } from 'vitest';
import { deadlineOf, isExpired, limitFor, pauseClock, restartClock, resumeClock, timeTakenMs } from './timing.ts';

const c = { openedAt: 0, pausedMs: 0, pausedAt: null, limitMs: 30_000, freezeMs: 0 };

test('a question expires two seconds after its deadline', () => {
  expect(isExpired(c, 32_000)).toBe(false);
  expect(isExpired(c, 32_001)).toBe(true);
});

test('a pause moves the deadline and is not time taken', () => {
  const resumed = resumeClock(pauseClock(c, 2_000), 182_000);
  expect(timeTakenMs(resumed, 185_000)).toBe(5_000);
  expect(deadlineOf(resumed)).toBe(210_000);
});

test('two pauses add up', () => {
  const once = resumeClock(pauseClock(c, 1_000), 11_000);
  const twice = resumeClock(pauseClock(once, 12_000), 22_000);
  expect(timeTakenMs(twice, 23_000)).toBe(3_000);
});

test('the clock stands still while paused', () => {
  const paused = pauseClock(c, 2_000);
  expect(timeTakenMs(paused, 500_000)).toBe(2_000);
  expect(isExpired(paused, 500_000)).toBe(false);
});

test('a question that expired before the pause stays expired', () => {
  expect(isExpired(pauseClock(c, 40_000), 40_000)).toBe(true);
});

test('pausing twice or resuming a running clock changes nothing', () => {
  const paused = pauseClock(c, 2_000);
  expect(pauseClock(paused, 9_000)).toEqual(paused);
  expect(resumeClock(c, 9_000)).toEqual(c);
});

test('time taken never passes the limit plus the freeze', () => {
  expect(timeTakenMs(c, 600_000)).toBe(30_000);
  expect(timeTakenMs({ ...c, freezeMs: 10_000 }, 600_000)).toBe(40_000);
});

test('a freeze moves the deadline but still counts as time taken', () => {
  const frozen = { ...c, freezeMs: 10_000 };
  expect(deadlineOf(frozen)).toBe(40_000);
  expect(timeTakenMs(frozen, 35_000)).toBe(35_000);
});

test('a restart gives the full time again from the resume, and keeps a freeze', () => {
  const restarted = restartClock({ ...c, pausedMs: 5_000, freezeMs: 10_000 }, 50_000);
  const resumed = resumeClock(restarted, 80_000);
  expect(timeTakenMs(resumed, 83_000)).toBe(3_000);
  expect(deadlineOf(resumed)).toBe(120_000);
});

test('without a limit nothing expires', () => {
  const free = { ...c, limitMs: null };
  expect(deadlineOf(free)).toBeNull();
  expect(isExpired(free, 9e9)).toBe(false);
  expect(timeTakenMs(free, 9e9)).toBe(9e9);
});

test('the host setting decides the limit', () => {
  expect(limitFor('question', 25)).toBe(25);
  expect(limitFor(60, 25)).toBe(60);
  expect(limitFor(null, 25)).toBeNull();
});
