import type { HostPlayer } from '../../../shared/contracts/game.ts';
import { REALMS } from '../../../shared/rules/constants.ts';

const STATUS = {
  waiting: { text: 'In Lobby', border: 'border-slate-600' },
  playing: { text: 'Playing', border: 'border-green-600' },
  finished: { text: '🏆 Quest Complete!', border: 'border-purple-600' },
};

function PlayerCard({ player, onKick }: { player: HostPlayer; onKick: () => void }) {
  const { text, border } = STATUS[player.status];
  const { icon, name } = REALMS[player.realm];
  const percent = player.total === 0 ? 0 : (100 * player.overall) / player.total;
  const rows = [
    ['XP:', player.xp, 'font-bold text-green-400'],
    ['Realm:', `${icon} ${name}`, 'text-blue-400'],
    ['Progress:', `${player.overall}/${player.total} (${player.correct} right)`, 'text-purple-400'],
  ];
  return (
    <li className={`player-card rounded-lg border-2 bg-slate-800/80 p-4 ${border} ${player.connected ? '' : 'disconnected'}`}>
      <div className="mb-3 flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-green-500 to-blue-500 text-xl">
            {player.avatar}
          </span>
          <div className="min-w-0">
            <p className="player-name truncate text-lg font-bold">{player.nickname}</p>
            <p className="flex items-center gap-2 text-xs text-gray-400">
              <span className={`connection-status-dot ${player.connected ? 'connected' : 'disconnected'}`} />
              {player.connected ? text : 'Disconnected'}
            </p>
          </div>
        </div>
        <button
          type="button"
          className="p-1 text-xl leading-none text-gray-400 hover:text-red-400"
          aria-label={`Remove ${player.nickname}`}
          title="Kick player"
          onClick={onKick}
        >
          ×
        </button>
      </div>
      <dl className="space-y-1 text-sm">
        {rows.map(([label, value, color]) => (
          <div key={label} className="flex justify-between gap-2">
            <dt className="text-gray-400">{label}</dt>
            <dd className={String(color)}>{value}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-2 h-2 rounded-full bg-slate-700">
        <div
          className="realm-progress h-2 rounded-full bg-gradient-to-r from-green-500 to-blue-500"
          style={{ width: `${percent}%` }}
        />
      </div>
    </li>
  );
}

type Props = { players: HostPlayer[]; onKick: (player: HostPlayer) => void };

export const PlayerGrid = ({ players, onKick }: Props) => (
  <section className="retro-card rounded-lg p-6" aria-label="Players">
    <div className="mb-4 flex items-center justify-between">
      <h3 className="pixel-text text-sm text-green-400">PLAYERS</h3>
      <span className="text-gray-400">{`${players.length} in session`}</span>
    </div>
    {players.length === 0 && (
      <p className="py-8 text-center text-gray-400">
        Waiting for players to join...
        <span className="block text-green-400">Share the room code above!</span>
      </p>
    )}
    <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {players.map((player) => (
        <PlayerCard key={player.id} player={player} onKick={() => onKick(player)} />
      ))}
    </ul>
  </section>
);
