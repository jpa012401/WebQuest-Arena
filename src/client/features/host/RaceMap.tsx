import type { HostPlayer, HostView } from '../../../shared/contracts/game.ts';
import { REALMS } from '../../../shared/rules/constants.ts';

const SHOWN = 6;
const RING = { playing: 'border-green-500', waiting: 'border-blue-500', finished: 'border-purple-500' };

type StopProps = { icon: string; name: string; color: string; players: HostPlayer[] };

function Stop({ icon, name, color, players }: StopProps) {
  const isActive = players.some((p) => p.status === 'playing');
  const label = `${name}: ${players.length} player${players.length === 1 ? '' : 's'}`;
  return (
    <li className="relative z-[1] flex w-28 flex-shrink-0 flex-col items-center" aria-label={label} title={players.map((p) => p.nickname).join(', ')}>
      <div className="mb-2 flex h-32 flex-wrap-reverse content-start justify-center gap-0.5">
        {players.length > SHOWN && <span className="w-full text-center text-xs text-gray-300">{`+${players.length - SHOWN}`}</span>}
        {players.slice(0, SHOWN).map((p) => (
          <span key={p.id} className="player-marker w-9">
            <span className={`player-marker-avatar bg-slate-700 ${RING[p.status]}`}>{p.avatar}</span>
            <span className="w-full truncate text-center text-[10px] text-gray-200">{p.nickname}</span>
          </span>
        ))}
      </div>
      <div className={`realm-node-icon ${isActive ? 'active' : ''}`} style={{ borderColor: color, color }} aria-hidden="true">
        {icon}
        {players.length > 0 && <span className="realm-player-count">{players.length}</span>}
      </div>
      <span className="realm-node-label">{name}</span>
    </li>
  );
}

export function RaceMap({ view }: { view: HostView }) {
  const running = view.players.filter((p) => p.status !== 'finished');
  return (
    <section className="retro-card mb-6 rounded-lg p-6" aria-label="Quest map">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h3 className="pixel-text text-sm text-green-400">QUEST MAP - LIVE RACE</h3>
        <p className="flex gap-4 text-sm text-gray-400">
          <span className="text-green-400">● Playing</span>
          <span className="text-blue-400">● Waiting</span>
          <span className="text-purple-400">● Finished</span>
        </p>
      </div>
      <div className="overflow-x-auto pb-2">
        <ol className="relative mx-auto flex w-max min-w-full justify-between">
          <li className="absolute inset-x-8 top-[10.1rem] h-2 rounded bg-slate-600" aria-hidden="true" />
          {view.session.settings.enabledRealms.map((id) => (
            <Stop key={id} {...REALMS[id]} players={running.filter((p) => p.realm === id)} />
          ))}
          <Stop icon="🏁" name="Finish" color="#a855f7" players={view.players.filter((p) => p.status === 'finished')} />
        </ol>
      </div>
    </section>
  );
}
