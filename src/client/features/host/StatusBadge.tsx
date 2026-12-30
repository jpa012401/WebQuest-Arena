import type { SessionStatus } from '../../../shared/rules/session.ts';

const COLORS: Record<SessionStatus, string> = {
  waiting: 'bg-yellow-700',
  active: 'bg-green-700',
  paused: 'bg-blue-600',
  completed: 'bg-purple-600',
};

export const StatusBadge = ({ status }: { status: SessionStatus }) => (
  <span className={`status-badge rounded px-3 py-1 text-white ${COLORS[status]}`}>{status.toUpperCase()}</span>
);
