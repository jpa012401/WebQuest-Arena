import { expect, test } from 'vitest';
import { nextStatus, type SessionAction, type SessionStatus } from './session.ts';

const allowed: Partial<Record<SessionStatus, Partial<Record<SessionAction, SessionStatus>>>> = {
  waiting: { start: 'active' },
  active: { pause: 'paused', end: 'completed' },
  paused: { resume: 'active', end: 'completed' },
};
const statuses: SessionStatus[] = ['waiting', 'active', 'paused', 'completed'];
const actions: SessionAction[] = ['start', 'pause', 'resume', 'end'];

test.each(statuses.flatMap((s) => actions.map((a) => [s, a] as const)))('%s + %s', (status, action) => {
  expect(nextStatus(status, action)).toBe(allowed[status]?.[action] ?? null);
});
