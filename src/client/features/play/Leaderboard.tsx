import { useState } from 'react';
import type { LeaderboardEntry } from '../../../shared/contracts/game.ts';

const MEDALS = ['🥇', '🥈', '🥉'];
const TOP = 5;

type RowProps = { entry: LeaderboardEntry; isMe: boolean; moved: number };

const Row = ({ entry, isMe, moved }: RowProps) => (
  <div
    className={`leaderboard-item flex items-center gap-2 rounded p-2 ${isMe ? 'you' : ''} ${moved > 0 ? 'rank-up' : moved < 0 ? 'rank-down' : ''}`}
  >
    <span className="w-8 flex-shrink-0 text-lg">
      {entry.rank <= MEDALS.length ? (
        MEDALS[entry.rank - 1]
      ) : (
        <span className="text-sm text-gray-400">{`${entry.rank}.`}</span>
      )}
    </span>
    <span className={`min-w-0 flex-1 truncate ${isMe ? 'font-bold text-yellow-400' : 'text-gray-300'}`}>
      {entry.nickname}
    </span>
    <span className="font-mono text-sm text-green-400">{entry.xp}</span>
    {moved !== 0 && (
      <span className={`rank-change-indicator ${moved > 0 ? 'text-green-400' : 'text-red-400'}`}>
        {moved > 0 ? `▲${moved}` : `▼${-moved}`}
      </span>
    )}
  </div>
);

type Props = { entries: LeaderboardEntry[]; myId?: string; title?: string; className?: string };

export function Leaderboard({ entries, myId, title = 'TOP 5', className = 'retro-card p-4 lg:sticky lg:top-4' }: Props) {
  const [last, setLast] = useState({ entries, before: new Map<string, number>() });
  if (entries !== last.entries) {
    setLast({ entries, before: new Map(last.entries.map((e) => [e.id, e.rank])) });
  }
  const row = (entry: LeaderboardEntry) => (
    <Row entry={entry} isMe={entry.id === myId} moved={(last.before.get(entry.id) ?? entry.rank) - entry.rank} />
  );
  const me = entries.slice(TOP).find((e) => e.id === myId);

  return (
    <aside className={`rounded-lg ${className}`} aria-label="Leaderboard">
      <h2 className="pixel-text mb-3 text-xs text-green-400">{title}</h2>
      {entries.length === 0 && <p className="py-4 text-center text-gray-500">No players yet</p>}
      <ol className="space-y-2">
        {entries.slice(0, TOP).map((entry) => (
          <li key={entry.id}>{row(entry)}</li>
        ))}
      </ol>
      {me && (
        <div className="mt-3 border-t border-slate-600 pt-3">
          <p className="mb-2 text-xs text-gray-500">YOUR POSITION</p>
          {row(me)}
        </div>
      )}
    </aside>
  );
}
