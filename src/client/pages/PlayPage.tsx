import { useEffect, useRef } from 'react';
import { Navigate } from 'react-router';
import type { PlayState } from '../../shared/contracts/game.ts';
import { Button } from '../components/Button.tsx';
import { Message } from '../components/Message.tsx';
import { useToast } from '../components/Toast.tsx';
import { GameHeader } from '../features/play/GameHeader.tsx';
import { Leaderboard } from '../features/play/Leaderboard.tsx';
import { PopupView } from '../features/play/Popups.tsx';
import { QuestionCard } from '../features/play/QuestionCard.tsx';
import { PausedScreen, QuestScreen, RealmScreen, ReconnectingScreen } from '../features/play/screens.tsx';
import { useGame } from '../features/play/useGame.ts';
import { sound } from '../lib/sound.ts';
import type { PlayerConnection, PlayerStatus } from '../lib/usePlayerSocket.ts';
import { usePlayer } from './PlayerLayout.tsx';

function useReconnectedToast(status: PlayerStatus) {
  const toast = useToast();
  const wasOffline = useRef(false);
  useEffect(() => {
    if (status === 'offline') wasOffline.current = true;
    else if (status === 'online' && wasOffline.current) {
      wasOffline.current = false;
      toast('Reconnected successfully!', 'success');
    }
  }, [status, toast]);
}

function RealmProgress({ progress, answered }: { progress: PlayState['progress']; answered: boolean }) {
  const done = progress.inRealm - (answered ? 0 : 1);
  return (
    <div className="retro-card-blue mt-4 rounded-lg p-4">
      <div className="mb-2 flex items-center justify-between text-sm">
        <span className="text-gray-400">Realm Progress</span>
        <span className="text-blue-400">{`${progress.inRealm}/${progress.realmTotal}`}</span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-700">
        <div className="xp-bar h-full rounded-full" style={{ width: `${(100 * done) / progress.realmTotal}%` }} />
      </div>
    </div>
  );
}

/** The one thing that covers the game, if anything does. */
function Cover({ state, player, game }: { state: PlayState; player: PlayerConnection; game: ReturnType<typeof useGame> }) {
  const { result, paused, phase } = state;
  if (player.status === 'offline') return <ReconnectingScreen />;
  if (paused && phase !== 'finished') return <PausedScreen />;
  if (game.step === 'realm' && result?.realmComplete) {
    return <RealmScreen realm={result.realmComplete} onNext={() => void game.next()} />;
  }
  if (game.step === 'quest' && result?.questComplete) return <QuestScreen quest={result.questComplete} />;
  return null;
}

function Game({ state, player }: { state: PlayState; player: PlayerConnection }) {
  const game = useGame(state, player);
  const { popup, question } = game;
  const { session, progress } = state;
  useReconnectedToast(player.status);
  const isStart = useRef(state.phase === 'ready');
  useEffect(() => {
    if (isStart.current) sound.gameStart();
  }, []);

  if (state.phase === 'ready') {
    return (
      <>
        <Message title="GET READY!" color="green">
          <p>Your first question is opening...</p>
          <Button onClick={() => void game.next()}>Open it now</Button>
        </Message>
        <Cover state={state} player={player} game={game} />
      </>
    );
  }

  return (
    <div className="relative z-10 flex min-h-screen flex-col p-4">
      <title>Quest - WebQuest Arena</title>
      <a href="#question" className="skip-link">
        Skip to question
      </a>
      <GameHeader state={state} />
      <div className={`grid flex-1 grid-cols-1 content-start gap-4 ${session.showLeaderboard ? 'lg:grid-cols-4' : ''}`}>
        <main className={`min-w-0 ${session.showLeaderboard ? 'lg:order-2 lg:col-span-3' : ''}`}>
          <QuestionCard key={question?.id ?? 'none'} state={state} game={game} clockOffset={player.clockOffset} />
          <RealmProgress progress={progress} answered={state.result !== null} />
        </main>
        {session.showLeaderboard && (
          <div className="lg:order-1">
            <Leaderboard entries={player.leaderboard} myId={state.player.id} />
          </div>
        )}
      </div>
      {popup && <PopupView popup={popup} onDone={game.closePopup} />}
      <Cover state={state} player={player} game={game} />
    </div>
  );
}

export function PlayPage() {
  const player = usePlayer();
  const { state } = player;
  if (!state) return null;
  if (state.phase === 'ended') return <Navigate to="/review" replace />;
  if (state.phase === 'lobby') return <Navigate to="/lobby" replace />;
  return <Game state={state} player={player} />;
}
