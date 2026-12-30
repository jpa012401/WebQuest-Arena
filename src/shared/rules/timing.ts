import { SUBMIT_GRACE_MS } from './constants.ts';

/** All times are in milliseconds. `limitMs` is null when there is no time limit. */
export type Clock = {
  openedAt: number;
  pausedMs: number;
  pausedAt: number | null;
  limitMs: number | null;
  freezeMs: number;
};

/** 'question' uses each question's own limit. A number is seconds for every question. */
export type TimeLimitSetting = 'question' | 15 | 30 | 45 | 60 | null;

export const limitFor = (setting: TimeLimitSetting, questionLimitSec: number): number | null =>
  setting === 'question' ? questionLimitSec : setting;

const allowedMs = (c: Clock) => (c.limitMs === null ? null : c.limitMs + c.freezeMs);
const elapsedMs = (c: Clock, now: number) => (c.pausedAt ?? now) - c.openedAt - c.pausedMs;

export function deadlineOf(c: Clock): number | null {
  const allowed = allowedMs(c);
  return allowed === null ? null : c.openedAt + c.pausedMs + allowed;
}

export function isExpired(c: Clock, now: number): boolean {
  const allowed = allowedMs(c);
  return allowed !== null && elapsedMs(c, now) > allowed + SUBMIT_GRACE_MS;
}

export function timeTakenMs(c: Clock, now: number): number {
  return Math.min(elapsedMs(c, now), allowedMs(c) ?? Infinity);
}

export const pauseClock = (c: Clock, now: number): Clock => (c.pausedAt === null ? { ...c, pausedAt: now } : c);

export const resumeClock = (c: Clock, now: number): Clock =>
  c.pausedAt === null ? c : { ...c, pausedMs: c.pausedMs + now - c.pausedAt, pausedAt: null };

/** After a server restart: full time again, standing still until the host resumes. */
export const restartClock = (c: Clock, now: number): Clock => ({ ...c, openedAt: now, pausedMs: 0, pausedAt: now });
