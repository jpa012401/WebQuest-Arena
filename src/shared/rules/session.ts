export type SessionStatus = 'waiting' | 'active' | 'paused' | 'completed';
export type SessionAction = 'start' | 'pause' | 'resume' | 'end';

const TRANSITIONS: Record<SessionAction, { from: SessionStatus[]; to: SessionStatus }> = {
  start: { from: ['waiting'], to: 'active' },
  pause: { from: ['active'], to: 'paused' },
  resume: { from: ['paused'], to: 'active' },
  end: { from: ['active', 'paused'], to: 'completed' },
};

/** The status after an action, or null when the action is not allowed. */
export function nextStatus(status: SessionStatus, action: SessionAction): SessionStatus | null {
  const { from, to } = TRANSITIONS[action];
  return from.includes(status) ? to : null;
}
