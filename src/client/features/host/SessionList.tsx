import { useState } from 'react';
import { Link } from 'react-router';
import type { SessionSummary } from '../../../shared/contracts/game.ts';
import { Button } from '../../components/Button.tsx';
import { Confirm } from '../../components/Confirm.tsx';
import { useToast } from '../../components/Toast.tsx';
import { api } from '../../lib/api.ts';
import { messageOf } from '../../lib/failure.ts';
import { useLoad } from '../../lib/useLoad.ts';
import { StatusBadge } from './StatusBadge.tsx';

export function SessionList() {
  const { data: sessions, error, reload } = useLoad<SessionSummary[]>('/api/host/sessions');
  const [deleting, setDeleting] = useState<SessionSummary | 'all' | null>(null);
  const toast = useToast();

  async function remove() {
    if (!deleting) return;
    const path = deleting === 'all' ? '/api/host/sessions' : `/api/host/sessions/${deleting.code}`;
    setDeleting(null);
    try {
      await api(path, { method: 'DELETE' });
      toast(deleting === 'all' ? 'All sessions deleted' : 'Session deleted', 'success');
    } catch (failure) {
      toast(messageOf(failure), 'error');
    }
    await reload();
  }

  return (
    <section className="retro-card-blue mx-auto mt-8 max-w-3xl rounded-lg p-6 text-left" aria-labelledby="sessions">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 id="sessions" className="pixel-text text-sm text-blue-400">
          ALL SESSIONS
        </h2>
        {sessions && sessions.length > 0 && (
          <Button color="red" className="px-3 py-1 text-sm" onClick={() => setDeleting('all')}>
            Clear All
          </Button>
        )}
      </div>
      {error && (
        <p className="text-red-400" role="alert">
          {error}{' '}
          <button type="button" className="underline" onClick={() => void reload()}>
            Try again
          </button>
        </p>
      )}
      {sessions?.length === 0 && <p className="py-4 text-center text-gray-400">No sessions yet</p>}
      <ul className="space-y-3">
        {sessions?.map((session) => (
          <li
            key={session.code}
            className="flex items-center gap-3 rounded-lg border-2 border-slate-600 bg-slate-800/80 p-4 hover:border-green-500"
          >
            <Link to={`/host?code=${session.code}`} className="min-w-0 flex-1">
              <span className="block truncate text-lg font-bold">{session.name}</span>
              <span className="text-sm text-gray-400">
                Code: <span className="text-yellow-400">{session.code}</span>
                {` · ${session.playerCount} players · ${new Date(session.createdAt).toLocaleString()}`}
              </span>
            </Link>
            <StatusBadge status={session.status} />
            <button
              type="button"
              className="rounded p-2 text-red-400 hover:bg-red-900/30"
              aria-label={`Delete ${session.name}`}
              title="Delete session"
              onClick={() => setDeleting(session)}
            >
              🗑
            </button>
          </li>
        ))}
      </ul>
      {deleting && (
        <Confirm
          title={deleting === 'all' ? 'CLEAR ALL SESSIONS' : 'DELETE SESSION'}
          message={
            deleting === 'all'
              ? 'This permanently deletes every session with its players and answers. It cannot be undone.'
              : `This permanently deletes "${deleting.name}" with its players and answers.`
          }
          action={deleting === 'all' ? 'Delete All' : 'Delete'}
          onConfirm={() => void remove()}
          onClose={() => setDeleting(null)}
        />
      )}
    </section>
  );
}
