import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import type { HostPlayer, HostView, Session } from '../../../shared/contracts/game.ts';
import { nextStatus, type SessionAction } from '../../../shared/rules/session.ts';
import { Button } from '../../components/Button.tsx';
import { Confirm } from '../../components/Confirm.tsx';
import { useToast } from '../../components/Toast.tsx';
import { copyText } from '../../lib/copyText.ts';
import { messageOf } from '../../lib/failure.ts';
import { formatTime } from '../../lib/format.ts';
import { Leaderboard } from '../play/Leaderboard.tsx';
import { PlayerGrid } from './PlayerGrid.tsx';
import { RaceMap } from './RaceMap.tsx';
import { StatusBadge } from './StatusBadge.tsx';

function JoinInfo({ view, addresses }: { view: HostView; addresses: string[] }) {
  const { session, players } = view;
  const code = useRef<HTMLSpanElement>(null);
  const toast = useToast();
  async function copy() {
    if (!code.current) return;
    const done = await copyText(code.current);
    toast(done === 'copied' ? 'Room code copied!' : 'The code is selected. Copy it with Ctrl+C or ⌘C.', 'success');
  }
  return (
    <section className="retro-card mb-6 rounded-lg p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="pixel-title break-words text-lg text-green-400">{session.name}</h1>
        <p className="flex items-center gap-3">
          <StatusBadge status={session.status} />
          <span className="text-xl text-gray-300">{`${players.length} Players`}</span>
        </p>
      </div>
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <div>
          <p className="text-gray-400">Room Code:</p>
          <p className="flex flex-wrap items-center gap-4">
            <span ref={code} className="room-code text-yellow-400">
              {session.code}
            </span>
            <Button color="slate" className="px-3 py-1 text-sm" onClick={() => void copy()}>
              Copy
            </Button>
          </p>
        </div>
        <div>
          <p className="text-gray-400">Students open:</p>
          {addresses.length === 0 && (
            <p className="text-yellow-400">
              This computer isn&apos;t on a network. Connect it to the classroom Wi-Fi, then restart the server.
            </p>
          )}
          <ul className="text-2xl text-white">
            {addresses.map((address) => (
              <li key={address} className="select-all break-all">
                {address}
              </li>
            ))}
          </ul>
          {addresses.length > 1 && <p className="text-sm text-gray-400">If one doesn&apos;t open, try the next.</p>}
        </div>
      </div>
    </section>
  );
}

/** Time since the start, pauses included. */
function GameTime({ session }: { session: Session }) {
  const { startedAt, endedAt } = session;
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (startedAt === null || endedAt !== null) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [startedAt, endedAt]);
  if (startedAt === null) return null;
  return (
    <p className="mb-4 rounded-lg border border-slate-600 bg-slate-800 p-3 text-center">
      <span className="block text-xs text-gray-400">TIME SINCE START</span>
      <span className="font-mono text-2xl text-green-400">{formatTime(Math.max(0, (endedAt ?? now) - startedAt))}</span>
    </p>
  );
}

const ACTIONS = [
  { action: 'start', text: 'START GAME', color: 'green' },
  { action: 'pause', text: 'PAUSE GAME', color: 'yellow' },
  { action: 'resume', text: 'RESUME GAME', color: 'blue' },
  { action: 'end', text: 'END GAME', color: 'red' },
] as const;

type ControlProps = { view: HostView; isBusy: boolean; onAction: (action: SessionAction) => void };

function Controls({ view, isBusy, onAction }: ControlProps) {
  const { session, players } = view;
  const isEmpty = session.status === 'waiting' && players.length === 0;
  return (
    <section className="retro-card-blue rounded-lg p-6" aria-label="Game controls">
      <h3 className="pixel-text mb-4 text-sm text-blue-400">GAME CONTROLS</h3>
      <GameTime session={session} />
      <div className="space-y-3">
        {ACTIONS.filter(({ action }) => nextStatus(session.status, action)).map(({ action, text, color }) => (
          <Button
            key={action}
            color={color}
            className="w-full px-4 py-3 text-lg"
            disabled={isBusy || isEmpty}
            onClick={() => onAction(action)}
          >
            {text}
          </Button>
        ))}
        {isEmpty && <p className="text-center text-sm text-yellow-400">Waiting for players to join...</p>}
        {session.status !== 'waiting' && (
          <Link
            to={`/host/analytics?session=${session.code}`}
            className="retro-btn block w-full rounded border-purple-400 bg-purple-600 px-4 py-3 text-center text-lg text-white hover:bg-purple-500"
          >
            VIEW ANALYTICS
          </Link>
        )}
        <Link to="/host" className="block border-t border-slate-600 pt-3 text-center text-blue-400 hover:text-blue-300">
          All sessions
        </Link>
      </div>
    </section>
  );
}

function QuickStats({ view }: { view: HostView }) {
  const { players, questionCount } = view;
  const count = (status: HostPlayer['status']) => players.filter((p) => p.status === status).length;
  const totalXp = players.reduce((sum, p) => sum + p.xp, 0);
  const stats = [
    ['Playing', count('playing'), 'text-green-400'],
    ['Finished', count('finished'), 'text-blue-400'],
    ['Avg XP', players.length === 0 ? 0 : Math.round(totalXp / players.length), 'text-yellow-400'],
    ['Questions', questionCount, 'text-purple-400'],
  ];
  return (
    <section className="retro-card-yellow rounded-lg p-6" aria-label="Quick stats">
      <h3 className="pixel-text mb-4 text-sm text-yellow-400">QUICK STATS</h3>
      <ul className="grid grid-cols-2 gap-4 text-center">
        {stats.map(([label, value, color]) => (
          <li key={label}>
            <span className={`block text-3xl font-bold ${color}`}>{value}</span>
            <span className="text-sm text-gray-400">{label}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

type Props = {
  view: HostView;
  online: boolean;
  addresses: string[];
  act: (action: SessionAction) => Promise<unknown>;
  kick: (playerId: string) => Promise<unknown>;
};

export function SessionView({ view, online, addresses, act, kick }: Props) {
  const toast = useToast();
  const [asking, setAsking] = useState<'end' | HostPlayer | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  async function run(work: Promise<unknown>) {
    setIsBusy(true);
    try {
      await work;
    } catch (failure) {
      toast(messageOf(failure), 'error');
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <>
      {!online && (
        <p role="alert" className="mb-4 rounded border-2 border-red-400 bg-red-900/50 p-3 text-center text-lg">
          Connection lost. Reconnecting...
        </p>
      )}
      <JoinInfo view={view} addresses={addresses} />
      <div className="mb-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Controls
          view={view}
          isBusy={isBusy}
          onAction={(action) => {
            if (action === 'end') setAsking('end');
            else void run(act(action));
          }}
        />
        <QuickStats view={view} />
        <Leaderboard entries={view.leaderboard} title="TOP PLAYERS" className="retro-card-purple p-6" />
      </div>
      <RaceMap view={view} />
      <PlayerGrid players={view.players} onKick={setAsking} />
      {asking === 'end' && (
        <Confirm
          title="END GAME?"
          message="Every student stops now and goes to their review. This cannot be undone."
          action="End game"
          onConfirm={() => {
            setAsking(null);
            void run(act('end'));
          }}
          onClose={() => setAsking(null)}
        />
      )}
      {asking !== null && asking !== 'end' && (
        <Confirm
          title="KICK PLAYER"
          message={`Remove ${asking.nickname} from the session? Their answers are deleted.`}
          action="Kick Player"
          onConfirm={() => {
            setAsking(null);
            void run(kick(asking.id));
          }}
          onClose={() => setAsking(null)}
        />
      )}
    </>
  );
}
