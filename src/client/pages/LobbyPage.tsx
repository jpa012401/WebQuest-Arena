import { useEffect, useRef, useState } from 'react';
import { Navigate, useNavigate } from 'react-router';
import type { LobbyPlayer } from '../../shared/contracts/game.ts';
import { REALMS } from '../../shared/rules/constants.ts';
import { Confirm } from '../components/Confirm.tsx';
import { Overlay } from '../components/Overlay.tsx';
import { useToast } from '../components/Toast.tsx';
import { messageOf } from '../lib/failure.ts';
import { playerToken } from '../lib/playerToken.ts';
import { sound } from '../lib/sound.ts';
import { usePlayer } from './PlayerLayout.tsx';

function Countdown() {
  const navigate = useNavigate();
  const [count, setCount] = useState(3);

  useEffect(() => {
    if (count > 0) sound.countdownTick();
    else sound.go();
    const timer = setTimeout(
      () => {
        if (count > 0) setCount(count - 1);
        else void navigate('/play', { replace: true });
      },
      count > 0 ? 1000 : 500,
    );
    return () => clearTimeout(timer);
  }, [count, navigate]);

  return (
    <Overlay label="The quest is starting">
      <p className="pixel-text mb-4 text-2xl text-yellow-400">QUEST BEGINS IN</p>
      <div className="countdown-number countdown-pulse" aria-live="assertive">
        {count > 0 ? count : 'GO!'}
      </div>
      <p className="mt-4 text-xl text-gray-400">Prepare yourself, adventurer!</p>
    </Overlay>
  );
}

const CONNECTION = {
  online: { text: 'Connected', color: 'text-green-400', dot: 'connected' },
  offline: { text: 'Disconnected', color: 'text-red-400', dot: 'disconnected' },
  connecting: { text: 'Connecting...', color: 'text-yellow-400', dot: 'connecting' },
};

/** Says who came in since the last list. */
function useArrivals(players: LobbyPlayer[], myId: string | undefined) {
  const toast = useToast();
  const known = useRef<Set<string> | null>(null);
  useEffect(() => {
    const before = known.current;
    known.current = new Set(players.map((p) => p.id));
    if (!before?.size) return;
    const fresh = players.filter((p) => !before.has(p.id) && p.id !== myId);
    if (fresh.length > 0) toast(`${fresh.map((p) => p.nickname).join(', ')} joined the quest!`);
  }, [players, myId, toast]);
}

export function LobbyPage() {
  const { state, status, players, ask } = usePlayer();
  const navigate = useNavigate();
  const toast = useToast();
  const waited = useRef(false);
  const [leaving, setLeaving] = useState(false);
  useArrivals(players, state?.player.id);

  if (!state) return null;
  if (state.phase === 'ended') return <Navigate to="/review" replace />;
  if (state.phase === 'lobby') waited.current = true;
  else if (!waited.current) return <Navigate to="/play" replace />;

  async function leave() {
    try {
      await ask('player:leave', {});
      playerToken.clear();
      await navigate('/');
    } catch (failure) {
      setLeaving(false);
      toast(messageOf(failure), 'error');
    }
  }

  const { session, player, progress } = state;
  const others = players.filter((p) => p.id !== player.id);
  const link = CONNECTION[status === 'online' || status === 'connecting' ? status : 'offline'];
  const info = [
    ['Room Code:', session.code, 'text-yellow-400 font-mono font-bold'],
    ['Questions:', progress.total, 'text-green-400'],
    ['Realms:', session.realms.length, 'text-blue-400'],
    ['Status:', 'Waiting', 'text-yellow-400'],
  ];

  return (
    <main className="relative z-10 min-h-screen p-4">
      <title>Quest Lobby - WebQuest Arena</title>
      {state.phase !== 'lobby' && <Countdown />}
      <header className="mx-auto mb-6 flex max-w-4xl items-center justify-between">
        <div>
          <h1 className="pixel-title text-xl text-green-400">QUEST LOBBY</h1>
          <p className="text-gray-400">{session.name}</p>
        </div>
        <div className="connection-status" role="status">
          <span className={link.color}>{link.text}</span>
          <div className={`connection-dot ${link.dot}`} />
        </div>
      </header>

      <div className="mx-auto grid max-w-4xl grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6">
          <section className="retro-card-yellow rounded-lg p-6 text-center">
            <h2 className="pixel-text mb-4 text-xs text-yellow-400">YOUR ADVENTURER</h2>
            <div className="avatar-display float-animation mx-auto mb-4">{player.avatar}</div>
            <p className="mb-2 break-words text-2xl font-bold text-white">{player.nickname}</p>
            <span className="status-badge bg-green-600 text-white">READY</span>
          </section>
          <section className="retro-card rounded-lg p-4">
            <h2 className="pixel-text mb-3 text-xs text-green-400">QUEST INFO</h2>
            <dl className="space-y-2 text-sm">
              {info.map(([label, value, color]) => (
                <div key={label} className="flex justify-between">
                  <dt className="text-gray-400">{label}</dt>
                  <dd className={String(color)}>{value}</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>

        <div className="space-y-6 lg:col-span-2">
          <section className="retro-card pulse-glow rounded-lg p-8 text-center">
            <h2 className="pixel-title mb-4 text-xl text-green-400">WAITING FOR HOST</h2>
            <div className="waiting-dots mb-4" aria-hidden="true">
              <span />
              <span />
              <span />
            </div>
            <p className="text-lg text-gray-400">The quest will begin once the host starts the game</p>
            <p className="mt-2 text-sm text-gray-500">Stay on this page - you&apos;ll be redirected automatically!</p>
          </section>

          <section className="retro-card-blue rounded-lg p-6">
            <h2 className="pixel-text mb-4 text-xs text-blue-400">REALMS TO CONQUER</h2>
            <ol className="space-y-2">
              {session.realms.map((id, i) => {
                const { name, topic, icon, color } = REALMS[id];
                return (
                  <li key={id} className="realm-preview-item">
                    <div className="realm-icon" style={{ borderColor: color, color }} aria-hidden="true">
                      {icon}
                    </div>
                    <div className="flex-1">
                      <div className="font-bold text-white">{name}</div>
                      <div className="text-sm text-gray-400">{topic}</div>
                    </div>
                    <div className="text-sm text-gray-500">#{i + 1}</div>
                  </li>
                );
              })}
            </ol>
          </section>

          <section className="retro-card rounded-lg p-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="pixel-text text-xs text-green-400">FELLOW ADVENTURERS</h2>
              <span className="text-sm text-gray-400">{others.length + 1} in lobby</span>
            </div>
            {others.length === 0 && <p className="py-4 text-center text-gray-500">Waiting for other players...</p>}
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
              {others.map((other) => (
                <li
                  key={other.id}
                  className="player-card pop-in rounded-lg border-2 border-slate-600 bg-slate-800/50 p-3 text-center"
                >
                  <div className="mini-avatar mx-auto mb-2">{other.avatar}</div>
                  <div className="truncate text-sm font-bold text-white">{other.nickname}</div>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>

      <div className="mx-auto mt-6 max-w-4xl text-center">
        <button type="button" className="text-sm text-gray-500 hover:text-red-400" onClick={() => setLeaving(true)}>
          Leave Quest
        </button>
      </div>
      {leaving && (
        <Confirm
          title="LEAVE QUEST?"
          message="Are you sure you want to leave the quest?"
          action="Leave"
          onConfirm={() => void leave()}
          onClose={() => setLeaving(false)}
        />
      )}
    </main>
  );
}
